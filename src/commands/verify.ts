import { test } from "./test.js";
import { emitJson, isJson, log } from "../lib/logger.js";
import { header } from "../ui/banner.js";

export interface VerifyOpts {
  verbose?: boolean;
  json?: boolean;
  vectorsPath?: string;
}

/**
 * Guided first-crash self-test.
 *
 * Latch side `ls_verify_first_crash()` (include/laststate/selftest.h)
 * performs inject -> capture -> spool -> decode -> delivered on the
 * target. On a host scaffold this runs the static + vector checks and
 * prints the guided chain; on a board, build + run `laststate verify`
 * after `laststate init` and flashing.
 */
export async function verify(rawOpts: VerifyOpts) {
  if (!isJson()) {
    header("LastState verify - guided first crash");
    log.dim("inject -> capture -> spool -> decode -> delivered");
    console.log("");
    log.dim("Runs `ls_verify_first_crash()` on target + host checks. NOT hardware-tested here.");
    console.log("");
  }

  await test({ verbose: rawOpts.verbose, json: rawOpts.json, vectorsPath: rawOpts.vectorsPath });

  if (isJson() || rawOpts.json) {
    emitJson({
      chain: ["inject", "capture", "spool", "decode", "delivered"],
      latch_api: "ls_verify_first_crash",
      header: "laststate/selftest.h",
    });
    return;
  }
  console.log("");
  log.ok("Guided chain: inject -> capture -> spool -> decode -> delivered.");
  log.dim("On a board, run ls_verify_first_crash(&report) after ls_boot(); report.* marks each step.");
}
