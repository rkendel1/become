/**
 * expo-asset for the extension. On the phone a bundled asset (the background sounds, the icon) has a local file path
 * after `downloadAsync()`, and the studio reads that file at any position while it mixes. In the extension the asset is
 * a file of the extension itself; `downloadAsync()` copies its bytes into BECOME's cache folder and points `localUri`
 * there, so the same code reads it the same way. Nothing is fetched from anywhere but the extension.
 */
import * as Real from "expo-asset";
import { Directory, File, Paths } from "./file-system";

export * from "expo-asset";

const cached = new Map<string, Promise<string>>();
function copyIn(asset: Real.Asset) {
  const key = (asset.hash ?? asset.uri).replace(/[^A-Za-z0-9._-]+/g, "_"); // a web asset's address can contain "/"
  let done = cached.get(key);
  if (!done) {
    done = (async () => {
      const folder = new Directory(Paths.cache, "assets");
      folder.create({ intermediates: true, idempotent: true });
      const file = new File(folder, key.endsWith(`.${asset.type}`) ? key : `${key}.${asset.type}`);
      if (!file.exists) {
        const response = await fetch(asset.uri);
        if (!response.ok) throw new Error(`The extension is missing ${asset.name}.`);
        file.write(new Uint8Array(await response.arrayBuffer()));
      }
      return file.uri;
    })();
    done.catch(() => cached.delete(key));
    cached.set(key, done);
  }
  return done;
}

export class Asset extends Real.Asset {
  static fromModule(module: number | string | { uri: string }) {
    const asset = Real.Asset.fromModule(module as number);
    asset.downloadAsync = async () => { asset.localUri = await copyIn(asset); asset.downloaded = true; return asset; };
    return asset;
  }
}
