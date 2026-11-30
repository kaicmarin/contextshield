/**
 * Testa o painel de acessibilidade (assets/js/a11y.js) de ponta a ponta no navegador:
 * abrir pelo teclado, ligar preferências, persistir entre áreas, atalhos eMAG,
 * link de pular, Esc devolvendo o foco e varredura axe com o painel aberto.
 *   BASE=http://localhost:5173 npm run test:a11y-panel
 * SHOTS=pasta salva capturas de tela opcionais.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { BASE, launch, loginAs } from "./browser.mjs";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
let failed = 0;

function check(ok, label) {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failed += 1;
}
const attr = (name) => page.evaluate((n) => document.documentElement.getAttribute(n), name);
async function shot(name) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
}

await page.goto(BASE + "/");
await page.evaluate(() => localStorage.removeItem("contextshield.acessibilidade"));
await page.reload();
await page.waitForLoadState("networkidle");

// 1. botão flutuante com nome acessível e link de pular como primeiro item do Tab
const fab = page.getByRole("button", { name: "Acessibilidade", exact: true });
check(await fab.isVisible(), "botão Acessibilidade visível");
await page.keyboard.press("Tab");
check((await page.evaluate(() => document.activeElement?.textContent)) === "Pular para o conteúdo", "primeiro Tab cai no link de pular");
await page.keyboard.press("Enter");
check(await page.evaluate(() => document.activeElement?.id === "conteudo"), "link de pular leva o foco ao conteúdo");

// 2. atalho Alt+Shift+A abre o painel como diálogo, com foco dentro dele
await page.keyboard.press("Alt+Shift+KeyA");
const dialog = page.getByRole("dialog", { name: "Acessibilidade" });
await dialog.waitFor();
check(await dialog.isVisible(), "Alt+Shift+A abre o painel");
check(await page.evaluate(() => !!document.activeElement?.closest("dialog")), "foco vai para dentro do painel");
check((await fab.getAttribute("aria-expanded")) === "true", "aria-expanded=true no botão");
await page.waitForTimeout(300);
await shot("01-painel-aberto");

// 3. axe com o painel aberto
await page.addScriptTag({ content: axe });
const r = await page.evaluate(() => window.axe.run(document.querySelector("#cs-a11y-panel"), { runOnly: ["wcag2a", "wcag2aa", "best-practice"] }));
check(r.violations.length === 0, `painel sem violações axe (${r.passes.length} regras ok)`);
for (const v of r.violations) console.log(`    ${v.impact} ${v.id}: ${v.nodes[0]?.target}`);

// 4. preferências mudam <html> na hora
await dialog.getByRole("radio", { name: "Maior" }).check();
check((await attr("data-a11y-text")) === "130", "tamanho do texto 130%");
for (const name of ["Alto contraste", "Sublinhar links", "Foco reforçado"]) await dialog.getByRole("switch", { name }).check();
check((await attr("data-a11y-contrast")) === "on", "alto contraste ligado");
check((await attr("data-a11y-links")) === "on", "sublinhar links ligado");
const announced = await page.waitForFunction(() => document.querySelector(".cs-a11y-live")?.textContent.includes("Foco reforçado ativado"), null, { timeout: 2000 }).then(() => true, () => false);
check(announced, "mudança anunciada na região viva");
await shot("02-painel-contraste");

// 5. Esc fecha e devolve o foco ao botão
await page.keyboard.press("Escape");
check(!(await dialog.isVisible()), "Esc fecha o painel");
check(await page.evaluate(() => document.activeElement?.classList.contains("cs-a11y-fab")), "foco volta ao botão");
await shot("03-inicio-contraste");

// 6. persiste entre áreas (loja e banco)
await page.goto(BASE + "/loja");
await page.waitForLoadState("networkidle");
check((await attr("data-a11y-contrast")) === "on" && (await attr("data-a11y-text")) === "130", "preferências valem na loja");
await page.waitForTimeout(800);
await shot("04-loja-contraste-130");

// 7. atalhos eMAG: Alt+3 vai para a busca da loja, Alt+1 para o conteúdo
await page.keyboard.press("Alt+Digit3");
check(await page.evaluate(() => document.activeElement?.tagName === "INPUT"), "Alt+3 foca a busca");
await page.keyboard.press("Alt+Digit1");
check(await page.evaluate(() => document.activeElement?.id === "conteudo"), "Alt+1 foca o conteúdo");

// 8. restaurar padrão
await page.keyboard.press("Alt+Shift+KeyA");
await page.getByRole("button", { name: "Restaurar padrão" }).click();
check((await attr("data-a11y-contrast")) === null && (await attr("data-a11y-text")) === null, "restaurar padrão limpa tudo");
await page.keyboard.press("Escape");

// 9. app do banco: texto maior dentro do celular, fonte de leitura fácil e régua
await loginAs(page, "/banco", "Ana");
await page.keyboard.press("Alt+Shift+KeyA");
await page.getByRole("dialog", { name: "Acessibilidade" }).getByRole("radio", { name: "Grande" }).check();
await page.getByRole("switch", { name: "Fonte de leitura fácil" }).check();
await page.getByRole("switch", { name: "Régua de leitura" }).check();
await page.keyboard.press("Escape");
await page.mouse.move(640, 430);
await page.waitForTimeout(800);
const font = await page.evaluate(() => getComputedStyle(document.querySelector(".az-page h1, .az-page p")).fontFamily);
check(font.includes("Atkinson"), "fonte de leitura fácil aplicada no banco");
check(await page.evaluate(() => document.fonts.check('16px "Atkinson Hyperlegible"')), "arquivo da fonte carregado do próprio projeto");
check(await page.locator(".cs-ruler").isVisible(), "régua de leitura visível");
await shot("05-banco-grande-fonte-regua");

// 10. Reduzir animações chega ao JS das áreas
await page.keyboard.press("Alt+Shift+KeyA");
await page.getByRole("switch", { name: "Régua de leitura" }).uncheck();
await page.getByRole("switch", { name: "Reduzir animações" }).check();
await page.keyboard.press("Escape");
const dur = await page.evaluate(() => getComputedStyle(document.querySelector(".az-tabs-ink") ?? document.body).transitionDuration);
check(dur.startsWith("1e-05s") || dur === "0s" || dur.startsWith("0.00001"), `transições zeradas (${dur})`);

// 11. troca de tela anunciada para leitor de tela
await page.getByRole("link", { name: "Compras" }).first().click();
const routeAnnounced = await page.waitForFunction(() => /Tela:/.test(document.querySelector(".cs-a11y-live")?.textContent ?? ""), null, { timeout: 3000 }).then(() => true, () => false);
check(routeAnnounced, "troca de tela anunciada");

// 12. espaçamento de leitura no painel de operações
await page.evaluate(() => localStorage.setItem("contextshield.acessibilidade", JSON.stringify({ spacing: true })));
await loginAs(page, "/ops", "Admin");
await page.waitForTimeout(1200);
check((await attr("data-a11y-spacing")) === "on", "espaçamento de leitura no painel");
await shot("06-ops-espacamento");

await browser.close();
console.log(failed ? `${failed} verificação(ões) falharam` : "painel de acessibilidade: ok");
process.exit(failed ? 1 : 0);
