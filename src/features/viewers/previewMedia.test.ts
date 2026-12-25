import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as ipc from "@/platform/ipc";
import { acquireMediaBlob, invalidateMediaCache, readMediaBytes } from "./previewMedia";

beforeEach(() => {
  vi.spyOn(ipc, "isTauri").mockReturnValue(true);
  vi.spyOn(ipc.commands, "fsProbe").mockResolvedValue({
    status: "ok",
    data: { size: 0, binary: true, tooLarge: false },
  });
});

afterEach(() => {
  invalidateMediaCache();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps shared media alive until the last preview closes, even during a pending read", async () => {
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: () => "blob:video", revokeObjectURL });
  const first = acquireMediaBlob("/a.mp4");
  const second = acquireMediaBlob("/a.mp4");
  first.release();
  invalidateMediaCache();
  expect(await second.url).toBe("blob:video");
  expect(revokeObjectURL).not.toHaveBeenCalled();
  second.release();
  await Promise.resolve();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:video");
});

it("drops idle media bytes and reuses recent reads", async () => {
  vi.useFakeTimers();
  const probe = ipc.commands.fsProbe;
  await readMediaBytes("/a.mp4");
  await readMediaBytes("/a.mp4");
  expect(probe).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60_000);
  await readMediaBytes("/a.mp4");
  expect(probe).toHaveBeenCalledTimes(2);
});
