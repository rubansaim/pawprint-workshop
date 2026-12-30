const LEVEL = (status) => (status >= 500 ? "error" : status >= 400 ? "warn " : "info ");

/** One line per request. Cart ids are shortened because whoever has the whole id can open the cart. */
export function formatRequest({ method, path, status, ms, ip, problem }, at = new Date()) {
  const shown = path.replace(/(\/cart\/[\w-]{6})[\w-]+/, "$1…");
  return `${at.toISOString()} ${LEVEL(status)} ${method} ${shown} ${status} ${ms}ms ip=${ip}${problem ? ` ${JSON.stringify(problem)}` : ""}`;
}

export const logRequest = (entry) => console.log(formatRequest(entry));
