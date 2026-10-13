// Public, versioned URLs only. No storage credentials belong in the app.
export function storageUrl(storage, tag, name) {
  if (
    !storage ||
    storage.provider !== "r2" ||
    !/^[a-z0-9][a-z0-9-]{2,62}$/.test(storage.bucket)
  )
    throw new Error("Invalid R2 release storage configuration.");
  const base = new URL(storage.publicUrl);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    /%|\.\./.test(storage.publicUrl)
  )
    throw new Error("R2 downloads require a credential-free HTTPS base URL.");
  if (
    !/^v\d+\.\d+\.\d+(?:-alpha\.[1-9]\d*)?$/.test(tag) ||
    !/^[A-Za-z0-9_.-]+$/.test(name)
  )
    throw new Error("Invalid R2 artifact path.");
  return base.href.replace(/\/$/, "") + "/" + tag + "/" + name;
}
