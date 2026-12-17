// Follow the system theme. Runs before the page is drawn, so it never flashes.
const dark = matchMedia("(prefers-color-scheme: dark)")
const applyTheme = () => document.documentElement.classList.toggle("dark", dark.matches)
dark.addEventListener("change", applyTheme)
applyTheme()
