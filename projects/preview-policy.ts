export function previewBlockReason(
  pageProtocol: string,
  target: string,
): string | null {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return "项目地址暂不可用，请检查链接。";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return "此地址不支持网页预览。";
  if (pageProtocol === "https:" && url.protocol === "http:")
    return "此项目使用 HTTP，当前 HTTPS 页面无法内嵌；请在新窗口访问。";
  return null;
}
