/** Hands a file made by the server to the browser's own download. */
export function saveFile(name: string, content: Blob) {
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // the browser may still be reading it: Safari cancels a download whose address is removed at once
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
