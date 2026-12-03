import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join, resolve } from "node:path";
import { execa } from "execa";
import { saveProjectConfig, SUPPORTED_TARGETS } from "../lib/config-store.js";
import { emitJson, isJson, log } from "../lib/logger.js";
import { header } from "../ui/banner.js";
import { celebrate, timer } from "../ui/spinner.js";
import { runTasks } from "../ui/tasks.js";
import { promptIfMissing } from "../ui/prompt.js";

export interface InitOpts {
  projectName?: string;
  target?: string;
  lep?: string;
  storage?: string;
  relayUrl?: string;
  traceUrl?: string;
  template?: string;
  git?: boolean;
  yes?: boolean;
}

const TARGET_ARCH: Record<string, string> = {
  esp32: "LS_ARCH_XTENSA",
  "cortex-m": "LS_ARCH_CORTEX_M",
  riscv: "LS_ARCH_RISCV",
  riscv64: "LS_ARCH_RISCV64",
  // Zephyr and Arduino run on many cores; pick the real one in main.c.
  zephyr: "LS_ARCH_UNKNOWN",
  arduino: "LS_ARCH_UNKNOWN",
  host: "LS_ARCH_LINUX",
};

const TARGET_PRESET: Record<string, string> = {
  // ESP-IDF builds latch as an IDF component: latch/CMakeLists.txt returns
  // early under ESP_PLATFORM, so the laststate::latch alias never exists
  // there. Use the component manager and REQUIRES latch.
  esp32: "# esp-idf: add latch as an IDF component (idf_component.yml -> latch: path: third_party/latch), then idf_component_register(SRCS \"main.c\" INCLUDE_DIRS \".\" REQUIRES latch)",
  "cortex-m": "add_subdirectory(third_party/latch)\ntarget_link_libraries(${PROJECT_NAME} PRIVATE laststate::latch)",
  riscv: "add_subdirectory(third_party/latch)\ntarget_link_libraries(${PROJECT_NAME} PRIVATE laststate::latch)",
  riscv64: "add_subdirectory(third_party/latch)\ntarget_link_libraries(${PROJECT_NAME} PRIVATE laststate::latch)",
  // Zephyr builds latch as a west module whose library target is
  // laststate_latch (zephyr/CMakeLists.txt), not laststate::latch.
  zephyr: "# zephyr: add latch as a west module, then target_sources(app PRIVATE src/main.c) and target_link_libraries(app PRIVATE laststate_latch)",
  arduino: "# arduino: copy latch/ into lib/, add -I lib/latch/src to the build flags, #include \"laststate/latch.h\"",
  host: "add_subdirectory(third_party/latch)\ntarget_link_libraries(${PROJECT_NAME} PRIVATE laststate::latch)",
};

function mainC(project: string, target: string): string {
  const device = `${project.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-001`;
  const arch = TARGET_ARCH[target] ?? "LS_ARCH_UNKNOWN";
  const heapNote = target === "arduino" ? "/* constrained profile: breadcrumbs 16 */\n" : "";
  const host = target === "host";
  // Board storage constructor + ready transport differ per board. On a
  // host we can emit a fully working binary; on embedded we pre-wire
  // everything we can and leave a single board sink to fill.
  const storageBlock = host
    ? `/* host: retained-RAM spool in .noinit-capable static memory */
static uint8_t s_spool[64 * 1024];
static ls_retained_storage_t s_retained;

    /* no-op host reset/critical */
    `
    : `static uint8_t s_spool[64 * 1024]; /* >= ls_storage_required_size() */
static ls_flash_storage_t s_flash;     /* per-board flash; see ls_*_flash_storage */
static uint8_t s_flash_workspace[4096];

    `;
  const transportBlock = host
    ? `ls_sink_transport_t s_stdout;
    /* host: ready stdout transport */
    if (ls_stdout_transport(&s_stdout) != LS_OK) return;`
    : `ls_sink_transport_t s_uart;
    /* pre-wired byte sink; supply your board's UART/CDC writer:
     *   static ls_result_t sink(void *ctx, const uint8_t *d, size_t n) { ... return LS_OK; }
     */
    ls_result_t (*sink)(void *, const uint8_t *, size_t) = 0; /* TODO board sink */
    if (sink && ls_uart_transport(&s_uart, sink, 0) != LS_OK) return;`;
  const storageRegister = host
    ? `if (ls_retained_ram_storage(&s_retained, s_spool, sizeof s_spool) != LS_OK) return;
    ls_storage_register(&s_retained.backend);`
    : `/* register a per-board ready backend, e.g.:
     *   ls_esp32_partition_storage(&s_flash, &dev, s_flash_workspace, sizeof s_flash_workspace, 4096);
     *   ls_stm32_flash_storage(&s_flash, &dev, s_flash_workspace, sizeof s_flash_workspace, 4096);
     *   ls_rp2040_flash_storage(&s_flash, &dev, s_flash_workspace, sizeof s_flash_workspace, 4096);
     *   ls_nrf_nvs_storage(&s_flash, &dev, s_flash_workspace, sizeof s_flash_workspace, 4096);
     * then ls_storage_register(&s_flash.backend); */
    (void)s_spool; (void)s_flash; (void)s_flash_workspace;`;
  return `#include "laststate/latch.h"
#include "laststate/board.h"
#include "laststate/fault_handler.h"
${heapNote}
static ls_identity_t s_identity = {
    .project_id = "${project}",
    .device_id = "${device}",
    .firmware_version = "v0.0.0",
    .firmware_build_id = "dev-build",
};

/* port defaults: timestamp_ms/reset/reset_info/critical. Replace with
 * the board port (ls_board_platform(ls_board_detect()) when available),
 * or wire your own. */
static uint32_t timestamp_ms(void *context) {
    (void)context;
    return 0; /* return a monotonic millisecond counter */
}

${storageBlock.trim()}

void app_init(void) {
    ls_platform_t platform = {0};
    platform.architecture = ${arch};
    platform.timestamp_ms = timestamp_ms;
    /* platform.reset / reset_info / enter_critical / leave_critical:
       wire board defaults (see ls_board_platform). */

    /* one-call fault entry (Cortex-M/ESP32; no-op on host) */
    ls_arch_install_fault_handler();

    ls_config_t cfg;
    if (ls_default_config(&cfg, &s_identity, &platform) != LS_OK) return;
    if (ls_init(&cfg) != LS_OK) return;

    ${storageRegister}

    ${transportBlock}
    /* transport registration (works alongside ls_quickstart): */
#if ${host ? "1" : "0"}
    ls_transport_register(&s_stdout.backend);
#else
    if (sink) ls_transport_register(&s_uart.backend);
#endif

    ls_capture_minimal_prepare();
    if (ls_boot() != LS_OK) return;
    ls_breadcrumb("app:init");

    /* guided first-crash self-test -> inject/capture/spool/decode/ok:
       ls_verify_first_crash(&(ls_verify_report_t){0});  // selftest.h */
    /* what is still missing? */
    /* ls_diagnose(diags, cap); */                       // board.h

}

${host ? `int main(void) { app_init(); return 0; }` : `/* embedded: call app_init() from your board startup. */`}
`;
}
function cmakePatch(target: string): string {
  return `${TARGET_PRESET[target] ?? TARGET_PRESET["cortex-m"]}\n`;
}

export async function init(rawOpts: InitOpts) {
  const answered = await promptIfMissing<InitOpts>(
    [
      { type: "input", name: "projectName", message: "Project name:", default: rawOpts.projectName ?? "MyLastStateProject" },
      { type: "list", name: "target", message: "Target platform:", choices: [...SUPPORTED_TARGETS], default: rawOpts.target ?? "cortex-m" },
    ],
    rawOpts,
  );
  const name = answered.projectName ?? "MyLastStateProject";
  const target = (answered.target ?? "cortex-m").toLowerCase();
  const lep = parseInt(answered.lep ?? "2", 10) === 1 ? 1 : 2;
  const storage = answered.storage ?? "flash";
  const relayUrl = answered.relayUrl ?? "http://localhost:8384";
  const traceUrl = answered.traceUrl ?? "http://localhost:8080";

  // ASCII banner is printed by the global hook; keep the context line.
  log.dim(`${name} · target ${target} · LEPv${lep}`);

  const devToken = `dev-${randomBytes(9).toString("hex")}`;
  const dir = resolve(process.cwd(), name);
  const isNewDir = name !== "MyLastStateProject" && !existsSync(dir);
  const elapsed = timer();

  await runTasks([
    {
      title: "Scaffold files",
      run: async () => {
        const cfg = {
          project: name,
          target,
          lep_version: lep,
          storage,
          relay_url: relayUrl,
          trace_url: traceUrl,
          ingest_token: devToken,
        };
        // NOTE: devToken is local-dev only — rotate before any shared use
        if (isNewDir) {
          mkdirSync(dir, { recursive: true });
          saveProjectConfig(cfg as never, dir);
          writeFileSync(join(dir, "main.c"), mainC(name, target));
          writeFileSync(join(dir, "CMakeLists.patch.txt"), `# append to your CMakeLists.txt:\n${cmakePatch(target)}`);
          if (target === "esp32") {
            writeFileSync(join(dir, "partition.csv"), `# Name, Type, SubType, Offset, Size\nnvs,data,nvs,0x9000,0x6000\nphy_init,data,phy,0xf000,0x1000\nfactory,app,factory,0x10000,1M\n`);
          }
          writeFileSync(
            join(dir, ".gitignore"),
            `build/\n.env\n*.lep\nlaststate-spool/\n`,
          );
        } else {
          saveProjectConfig(cfg as never, process.cwd());
          if (!existsSync("main.c")) writeFileSync("main.c", mainC(name, target));
        }
      },
    },
    {
      title: "Git init",
      enabled: () => answered.git !== false,
      run: async () => {
        try {
          const cwd = isNewDir ? dir : process.cwd();
          const inside = await execa("git", ["rev-parse", "--is-inside-work-tree"], { cwd, reject: false });
          if (inside.exitCode !== 0) {
            await execa("git", ["init"], { cwd, reject: false });
          }
        } catch { /* best-effort */ }
      },
    },
  ]);

  const result = {
    ok: true,
    project: name,
    target,
    dir: isNewDir ? dir : process.cwd(),
    files: isNewDir
      ? [`${name}/laststate.yaml`, `${name}/main.c`, `${name}/CMakeLists.patch.txt`]
      : ["laststate.yaml", "main.c"],
    next: ["add #include \"laststate/latch.h\"", "cmake --preset host-debug", "laststate mock", "laststate test"],
  };

  if (isJson()) {
    emitJson(result);
    return;
  }
  header("Done");
  celebrate(`${name} — ${result.files.length} files`, elapsed());
  log.dim(`CMake patch:\n  ${cmakePatch(target).split("\n").join("\n  ")}`);
  log.info("Next: laststate build && laststate mock && laststate test");
  console.log("");
}
