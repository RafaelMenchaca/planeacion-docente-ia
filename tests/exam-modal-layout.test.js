const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { JSDOM } = require("jsdom");

const ROOT = path.resolve(__dirname, "..");
const read = (relativePath) => fs.readFileSync(path.join(ROOT, relativePath), "utf8");

function harness() {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div id="biblioteca-exam-modal">
      <div class="biblioteca-modal-backdrop" id="bib-exam-backdrop"></div>
      <div class="biblioteca-modal-shell"><div class="biblioteca-modal-card"></div></div>
    </div>
  </body></html>`, { runScripts: "outside-only" });
  const { window } = dom;
  const context = dom.getInternalVMContext();
  const state = {
    planeaciones: Array.from({ length: 14 }, (_, index) => ({ id: `plan-${index + 1}`, tema: `Tema extenso ${index + 1}` })),
    selectedPlaneacionIds: ["plan-1"],
    selectedTypes: ["opcion_multiple"],
    questionCounts: { opcion_multiple: 5 },
    submitting: false,
    error: ""
  };
  window.escapeHtml = (value) => String(value ?? "");
  window.escapeBibliotecaDisplayText = (value, fallback) => String(value || fallback);
  window.BibliotecaExamModalState = {
    getState: () => state,
    addSelectedType: jest.fn((type) => state.selectedTypes.push(type)),
    setSelectedTypes: jest.fn((types) => { state.selectedTypes = types; }),
    setQuestionCount: jest.fn((type, count) => { state.questionCounts[type] = count; }),
    addSelectedPlaneacionId: jest.fn((id) => state.selectedPlaneacionIds.push(id)),
    setSelectedPlaneacionIds: jest.fn((ids) => { state.selectedPlaneacionIds = ids; })
  };
  window.closeBibliotecaExamModal = jest.fn();
  window.submitBibliotecaExamModal = jest.fn();
  vm.runInContext(read("js/features/biblioteca/biblioteca-modal-render.js"), context);
  vm.runInContext("BibliotecaModalRender.renderExamenes()", context);
  return { dom, window, state };
}

test("exam modal renders fixed header, scrollable body and sibling footer with contractual actions", () => {
  const { window } = harness();
  const card = window.document.querySelector(".biblioteca-exam-create-card");
  const header = card.querySelector(":scope > .bib-exam-head");
  const body = card.querySelector(":scope > .bib-exam-content");
  const footer = card.querySelector(":scope > .bib-exam-actions");
  expect(header).not.toBeNull();
  expect(body).not.toBeNull();
  expect(footer).not.toBeNull();
  expect(body.contains(footer)).toBe(false);
  expect(body.querySelectorAll("[data-bib-exam-planid]")).toHaveLength(14);
  expect(footer.querySelector("#bib-exam-cancel").textContent).toBe("Cancelar");
  expect(footer.querySelector("#bib-exam-submit").textContent).toContain("Crear examen de unidad con los temas");
  footer.querySelector("#bib-exam-submit").click();
  expect(window.submitBibliotecaExamModal).toHaveBeenCalledTimes(1);
  footer.querySelector("#bib-exam-cancel").click();
  expect(window.closeBibliotecaExamModal).toHaveBeenCalledTimes(1);
});

test("exam modal keeps type, count and topic state handlers unchanged", () => {
  const { window, state } = harness();
  const openType = window.document.querySelector('[data-bib-exam-type="pregunta_abierta"]');
  openType.checked = true;
  openType.dispatchEvent(new window.Event("change", { bubbles: true }));
  expect(state.selectedTypes).toContain("pregunta_abierta");
  expect(state.questionCounts.pregunta_abierta).toBe(1);

  const topic = window.document.querySelector('[data-bib-exam-planid="plan-2"]');
  topic.checked = true;
  topic.dispatchEvent(new window.Event("change", { bubbles: true }));
  expect(state.selectedPlaneacionIds).toContain("plan-2");
  expect(window.document.getElementById("bib-exam-topics-count").textContent).toBe("2 de 14 tema(s)");
});

test("exam modal CSS owns viewport bounds, one body scroll and a non-shrinking footer", () => {
  const css = read("css/dashboard.css");
  expect(css).toMatch(/\.biblioteca-exam-create-card\s*\{[\s\S]*display:\s*flex;[\s\S]*flex-direction:\s*column;[\s\S]*max-height:\s*calc\(100dvh - 2rem\);/);
  expect(css).toMatch(/\.bib-exam-content\s*\{[\s\S]*flex:\s*1 1 auto;[\s\S]*min-height:\s*0;[\s\S]*overflow-y:\s*auto;/);
  expect(css).toMatch(/\.bib-exam-actions\s*\{[\s\S]*flex:\s*0 0 auto;/);
  expect(css).not.toMatch(/\.bib-exam-topic-list\s*\{[^}]*overflow-y:\s*auto;/);
});

test("exam generation payload contract remains unchanged", () => {
  const source = read("js/pages/biblioteca.page.js");
  expect(source).toMatch(/unidad_id:\s*state\.unidadId/);
  expect(source).toMatch(/batch_id:\s*state\.conjuntoId/);
  expect(source).toMatch(/tipos_pregunta:\s*state\.selectedTypes/);
  expect(source).toMatch(/cantidades_pregunta:\s*cantidades/);
  expect(source).toMatch(/planeacion_ids:\s*state\.selectedPlaneacionIds/);
});
