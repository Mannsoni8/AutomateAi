import https from "node:https";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";

const blocked = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],
  ["169.254.0.0",16],["172.16.0.0",12],["192.168.0.0",16],
  ["192.0.0.0",24],["192.0.2.0",24],["198.18.0.0",15],["198.51.100.0",24],
  ["203.0.113.0",24],["224.0.0.0",4],["240.0.0.0",4],
]) blocked.addSubnet(address,prefix,"ipv4");
for (const [address,prefix] of [["::",96],["::ffff:0:0",96],["fc00::",7],["fe80::",10],["ff00::",8],["2001:db8::",32],["2002::",16],["64:ff9b::",96]]) {
  blocked.addSubnet(address,prefix,"ipv6");
}
export const isPrivateHost = (host = "") => {
  const name = host.replace(/^\[|\]$/g,"").toLowerCase();
  const family = isIP(name);
  return family ? blocked.check(name, family === 4 ? "ipv4" : "ipv6")
    : !name || name === "localhost" || /\.(localhost|local|internal)\.?$/.test(name) || name === "localhost.";
};
export const assertSafePublicHttpsUrl = (raw) => {
  if (typeof raw !== "string" || !raw.trim()) throw new Error("A valid HTTPS image URL is required");
  const url = new URL(raw.trim());
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || isPrivateHost(url.hostname))
    throw new Error("Private or invalid image URL");
  return url.toString();
};
export const isSafeCloudinaryImageUrl = (raw) => {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" && url.pathname.includes("/image/upload/");
  } catch { return false; }
};
// Resolve once and pin the validated address to the TLS connection. Reject redirects.
export const fetchPublicImage = async (raw) => {
  const url = new URL(assertSafePublicHttpsUrl(raw));
  const host = url.hostname.replace(/^\[|\]$/g,"");
  const addresses = isIP(host) ? [{address:host,family:isIP(host)}] : await lookup(host,{all:true});
  if (!addresses.length || addresses.some(({address}) => isPrivateHost(address))) throw new Error("Private image address");
  const pinned = addresses[0];
  return new Promise((resolve,reject) => {
    const request = https.get(url, {
      signal: AbortSignal.timeout(15000),
      lookup: (_host, options, callback) => options.all
        ? callback(null,[pinned]) : callback(null,pinned.address,pinned.family),
    }, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400) {
        response.destroy(); reject(new Error("Image redirects are not allowed")); return;
      }
      resolve(new Response(Readable.toWeb(response), {status:response.statusCode,headers:response.headers}));
    });
    request.on("error",reject);
  });
};
