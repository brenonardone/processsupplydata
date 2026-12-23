import { useState, type ClipboardEvent, type KeyboardEvent } from "react";

export interface GridColumn {
  key: string;
  label: string;
  type?: "text" | "number" | "date" | "datetime" | "select" | "checkbox";
  options?: string[];
  /** valores gravados na célula quando o checkbox está marcado/desmarcado
   * (ex.: "1"/"" para Ocupado, "X"/"" para Inoperante -- mesma convenção
   * das planilhas originais). */
  checkedValue?: string;
  uncheckedValue?: string;
  placeholder?: string;
  width?: number;
}

export type GridRow = Record<string, string>;

function emptyRow(columns: GridColumn[]): GridRow {
  return Object.fromEntries(columns.map((c) => [c.key, c.checkedValue !== undefined ? (c.uncheckedValue ?? "") : ""]));
}

/** Parser de TSV que respeita aspas -- o Excel envolve em aspas duplas
 * qualquer célula copiada cujo conteúdo tenha um tab, uma quebra de linha
 * ou uma aspa (dobrando a aspa interna: "" -> "). Sem isso, uma célula de
 * observação com texto em várias linhas quebrava a linha no meio e
 * desalinhava todas as colunas seguintes daquela linha em diante. */
function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i += 1; continue;
      }
      field += c; i += 1; continue;
    }
    if (c === '"' && field === "") { inQuotes = true; i += 1; continue; }
    if (c === "\t") { row.push(field); field = ""; i += 1; continue; }
    if (c === "\r") { i += 1; continue; }
    if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i += 1; continue; }
    field += c; i += 1;
  }
  row.push(field);
  rows.push(row);
  if (rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") rows.pop();
  return rows;
}

const DEFAULT_ROWS = 5;

export function EditableGrid({
  columns,
  onSubmit,
  busy,
}: {
  columns: GridColumn[];
  onSubmit: (rows: GridRow[]) => Promise<void>;
  busy?: boolean;
}) {
  const [rows, setRows] = useState<GridRow[]>(() =>
    Array.from({ length: DEFAULT_ROWS }, () => emptyRow(columns))
  );

  function updateCell(rowIndex: number, key: string, value: string) {
    setRows((prev) => {
      const next = prev.map((r) => ({ ...r }));
      next[rowIndex][key] = value;
      return next;
    });
  }

  function addRow() {
    setRows((prev) => [...prev, emptyRow(columns)]);
  }

  function removeRow(rowIndex: number) {
    setRows((prev) => prev.filter((_, i) => i !== rowIndex));
  }

  function clearAll() {
    setRows(Array.from({ length: DEFAULT_ROWS }, () => emptyRow(columns)));
  }

  /** Cola um bloco de células copiado do Excel (TSV: linhas separadas por
   * \n, colunas por \t), começando na célula onde o usuário colou —
   * preenche na mesma ordem das colunas da grade e cresce linhas conforme
   * necessário. */
  function handlePaste(e: ClipboardEvent<HTMLInputElement | HTMLSelectElement>, rowIndex: number, colIndex: number) {
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    e.preventDefault();

    const lines = parseTsv(text);

    setRows((prev) => {
      const next = prev.map((r) => ({ ...r }));
      lines.forEach((cells, li) => {
        const targetRow = rowIndex + li;
        while (next.length <= targetRow) next.push(emptyRow(columns));
        cells.forEach((cell, ci) => {
          const col = columns[colIndex + ci];
          if (col) next[targetRow][col.key] = cell.trim();
        });
      });
      return next;
    });
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>, rowIndex: number) {
    if (e.key === "Enter" && rowIndex === rows.length - 1) {
      addRow();
    }
  }

  const nonEmptyRows = () =>
    rows.filter((r) => Object.entries(r).some(([k, v]) => {
      const col = columns.find((c) => c.key === k);
      if (col?.checkedValue !== undefined) return v === col.checkedValue;
      return v.trim() !== "";
    }));

  async function submit() {
    const toSend = nonEmptyRows();
    if (toSend.length === 0) return;
    await onSubmit(toSend);
  }

  return (
    <div>
      <div className="grid-toolbar">
        <button type="button" className="btn" onClick={addRow}>+ Adicionar linha</button>
        <button type="button" className="btn" onClick={clearAll}>Limpar tudo</button>
        <span className="muted">
          Dica: cole um bloco copiado do Excel diretamente numa célula — ele preenche várias linhas/colunas de uma vez.
        </span>
      </div>
      <div className="grid-scroll">
        <table className="edit-grid">
          <thead>
            <tr>
              <th className="edit-grid-rownum"></th>
              {columns.map((c) => (
                <th key={c.key} style={c.width ? { minWidth: c.width } : undefined}>{c.label}</th>
              ))}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td className="edit-grid-rownum">{rowIndex + 1}</td>
                {columns.map((col, colIndex) => (
                  <td key={col.key}>
                    {col.type === "select" ? (
                      <select
                        value={row[col.key] ?? ""}
                        onChange={(e) => updateCell(rowIndex, col.key, e.target.value)}
                        onPaste={(e) => handlePaste(e, rowIndex, colIndex)}
                      >
                        <option value=""></option>
                        {col.options?.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : col.type === "checkbox" ? (
                      <input
                        type="checkbox"
                        checked={row[col.key] === (col.checkedValue ?? "1")}
                        onChange={(e) =>
                          updateCell(rowIndex, col.key, e.target.checked ? (col.checkedValue ?? "1") : (col.uncheckedValue ?? ""))
                        }
                      />
                    ) : (
                      <input
                        type="text"
                        inputMode={col.type === "number" ? "decimal" : undefined}
                        value={row[col.key] ?? ""}
                        placeholder={
                          col.placeholder ?? (col.type === "date" ? "dd/mm/aaaa" : col.type === "datetime" ? "dd/mm/aaaa hh:mm" : undefined)
                        }
                        onChange={(e) => updateCell(rowIndex, col.key, e.target.value)}
                        onPaste={(e) => handlePaste(e, rowIndex, colIndex)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex)}
                      />
                    )}
                  </td>
                ))}
                <td>
                  <button type="button" className="btn btn-danger" onClick={() => removeRow(rowIndex)}>×</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid-toolbar">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
          {busy ? "Enviando…" : `Enviar ${nonEmptyRows().length || ""} linha(s)`}
        </button>
      </div>
    </div>
  );
}
