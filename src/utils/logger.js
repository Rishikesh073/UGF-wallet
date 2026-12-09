export function createLogger(setLogs) {
  return function log(msg, type = "info", tag = "SYS") {
    const time = new Date().toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setLogs((prev) => [...prev, { msg, type, tag, time }]);
  };
}
