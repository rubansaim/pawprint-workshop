import { api } from "../lib/api.js";

export async function renderSignIn(root, onSignedIn) {
  root.innerHTML = `
    <form class="panel stack sign-in">
      <h1>Owner sign-in</h1>
      <input type="text" name="username" autocomplete="username" value="owner" hidden>
      <label class="field">Password <input name="password" type="password" autocomplete="current-password" required></label>
      <p class="notice bad" role="alert"></p>
      <button class="primary" type="submit">Sign in</button>
      <a class="link" href="/">Back to the shop</a>
    </form>`;
  const form = root.querySelector("form");
  const alert = form.querySelector("[role=alert]");
  const submit = form.querySelector("[type=submit]");
  const setup = () => (alert.textContent = "No owner password has been set. On the computer that runs the shop, run: npm run set-password");
  form.elements.password.focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    alert.textContent = "";
    try {
      await api("/admin/session", { method: "POST", body: { password: form.elements.password.value } });
      onSignedIn();
    } catch (error) {
      if (error.needsSetup) setup();
      else alert.textContent = error.message;
      submit.disabled = false;
      form.elements.password.select();
    }
  };
  const session = await api("/admin/session").catch(() => null);
  if (session?.needsSetup) setup();
}
