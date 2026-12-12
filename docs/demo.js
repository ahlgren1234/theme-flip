// The demo's colors are pure CSS. This adds the matchMedia() readout and the
// simulated banner's Cancel button. It only reads the visitor's color scheme.
const inputs = document.querySelectorAll('[name="demo"]');
const system = document.querySelector("#demo-system");
const cancel = document.querySelector("#demo-cancel");
const readout = document.querySelector("#demo-readout");
const prefersDark = matchMedia("(prefers-color-scheme: dark)");

function update() {
  const mode = document.querySelector('[name="demo"]:checked').value;
  const dark = mode === "dark" || (mode === "system" && prefersDark.matches);
  readout.textContent = `matchMedia("(prefers-color-scheme: dark)").matches → ${dark}`;
}

for (const input of inputs) input.addEventListener("change", update);
prefersDark.addEventListener("change", update);
// The browser may restore an earlier selection on back navigation.
addEventListener("pageshow", update);

cancel.addEventListener("click", () => {
  system.checked = true;
  system.focus(); // The button disappears with the banner.
  update();
});

cancel.hidden = false;
readout.hidden = false;
update();
