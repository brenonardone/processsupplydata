export function PeriodFilter({
  inicio,
  fim,
  onChange,
}: {
  inicio: string;
  fim: string;
  onChange: (range: { inicio: string; fim: string }) => void;
}) {
  return (
    <div className="filterbar">
      <div className="fld">
        <label htmlFor="inicio">De</label>
        <input id="inicio" type="date" value={inicio} onChange={(e) => onChange({ inicio: e.target.value, fim })} />
      </div>
      <div className="fld">
        <label htmlFor="fim">Até</label>
        <input id="fim" type="date" value={fim} onChange={(e) => onChange({ inicio, fim: e.target.value })} />
      </div>
      <div className="fld">
        <button className="btn" onClick={() => onChange({ inicio: "", fim: "" })}>Limpar período</button>
      </div>
    </div>
  );
}
