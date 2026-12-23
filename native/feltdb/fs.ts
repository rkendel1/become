import { Directory, File, FileMode } from "expo-file-system";
import { createFs, type Expo } from "../../shared/feltdb-fs";
export const { existsSync, realpathSync, mkdirSync, readdirSync, openSync, closeSync, fsyncSync, fdatasyncSync, fstatSync, statSync, readSync, writeSync, ftruncateSync, readFileSync, writeFileSync, renameSync, copyFileSync, linkSync, unlinkSync, settle } =
  createFs({ File, Directory, modes: { read: FileMode.ReadOnly, readWrite: FileMode.ReadWrite } } as unknown as Expo);
