const basePath = (import.meta.env.BASE_URL ?? '/').replace(/\/+$/, '');

export function withBase(path: string): string {
  return path.startsWith('/') ? `${basePath}${path}` : `${basePath}/${path}`;
}

export function withBaseSrcset(srcset: string): string {
  return srcset
    .split(',')
    .map((candidate) => {
      const trimmed = candidate.trim();
      const separatorIndex = trimmed.search(/\s/);
      const url = separatorIndex === -1 ? trimmed : trimmed.slice(0, separatorIndex);
      const descriptor = separatorIndex === -1 ? '' : trimmed.slice(separatorIndex);
      return url.startsWith('/') ? `${withBase(url)}${descriptor}` : trimmed;
    })
    .join(', ');
}

export function stripBase(pathname: string): string {
  if (basePath && pathname.startsWith(basePath)) {
    return pathname.slice(basePath.length) || '/';
  }
  return pathname;
}
