export const THEME_KEY = "sf-theme";
/** Runs before paint so a saved light choice doesn't flash dark first. Dark is the default. */
export const themeInitScript = `try{if(localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;
