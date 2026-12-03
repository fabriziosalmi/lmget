// lmget.org: runs before first paint to mark <html class="js">, restore any
// saved light/dark theme choice, and resolve the initial language from saved
// preference or browser/OS locale (it vs en).
const root = document.documentElement;
root.classList.add("js");
try {
  const theme = localStorage.getItem("lmget-theme");
  if (theme === "light" || theme === "dark") root.dataset.theme = theme;
} catch {
  // storage unavailable: follow system color-scheme
}
let lang = "";
try {
  const saved = localStorage.getItem("lmget-lang");
  if (saved === "en" || saved === "it") lang = saved;
} catch {
  // storage unavailable
}
if (!lang) {
  const prefs = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language || "en"];
  lang = prefs.some((l) => String(l).toLowerCase().startsWith("it")) ? "it" : "en";
}
root.lang = lang;
