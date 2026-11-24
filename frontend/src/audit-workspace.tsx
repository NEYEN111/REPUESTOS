import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Bell, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { Empty, ErrorBox, Loading, Pagination, useLoad } from "./lib";
import "./audit-workspace.css";

const outcomes = {
  rechazado: "Rechazado",
  aceptado: "Aceptado",
  alerta: "Alerta",
  registrado: "Registrado",
};
const actions: Record<string, string> = {
  permiso_denegado: "Permiso denegado",
  ingreso_aceptado: "Inicio de sesión aceptado",
  ingreso_rechazado: "Inicio de sesión rechazado",
  alerta_reiteracion: "Rechazos reiterados",
  demo_login: "Acceso de demostración",
  ajuste: "Ajuste de stock",
};
const areas: Record<string, string> = {
  seguridad: "Seguridad",
  inventory: "Inventario",
  users: "Cuentas",
  orders: "Pedidos",
  products: "Productos",
  inventory_policy: "Reglas de inventario",
  config: "Configuración",
  purchase_orders: "Compras",
};
const roles: Record<string, string> = {
  admin: "Administrador", cliente: "Cliente", empleado: "Empleado",
};
const timestamp = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short", timeStyle: "medium", timeZone: "America/Lima",
});
type AuditEvent = {
  id: number;
  created_at: string;
  entity: string;
  entity_id: string;
  action: string;
  actor: string;
  user_name: string;
  result: keyof typeof outcomes;
  rejections?: AuditEvent[];
  alert_ids?: number[];
  detail: {
    role?: string;
    http_status?: number;
    method?: string;
    evento?: string;
    ventana_minutos?: number;
    umbral?: number;
    responsable?: string;
    reason?: string;
    quantity?: number;
  };
};

function eventTime(event: AuditEvent) {
  return timestamp.format(new Date(event.created_at));
}
function actionName(action: string) {
  return actions[action] || action.replaceAll("_", " ");
}
function Outcome({ event }: { event: AuditEvent }) {
  return <span className={`audit-status audit-status--${event.result}`}>{outcomes[event.result]}</span>;
}
function Detail({ event, close, eventUrl }: { event: AuditEvent; close: () => void; eventUrl: (id: number) => string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [event.id]);

  const { detail } = event;
  const target = event.entity === "seguridad" ? "Ruta del servidor" : "Registro";
  const fields: [string, string | number][] = [
    ["Fecha y hora (Lima)", eventTime(event)],
    ["Cuenta", event.user_name],
    ["Rol al registrar", detail.role ? roles[detail.role] || detail.role : "Sin dato"],
    ["Actor", { sistema: "Sistema", usuario: "Usuario", agente: "Agente" }[event.actor] || event.actor],
    [target, [detail.method, event.entity_id].filter(Boolean).join(" ")],
  ];
  if (detail.http_status) fields.push(["Respuesta", `HTTP ${detail.http_status}`]);
  if (detail.evento) fields.push(["Evento observado", actionName(detail.evento)]);
  if (detail.umbral) fields.push(["Umbral de la alerta", `${detail.umbral} rechazos`]);
  if (detail.ventana_minutos) fields.push(["Ventana de observación", `${detail.ventana_minutos} minutos`]);
  if (detail.responsable) fields.push(["Responsable de atención", detail.responsable]);
  if (typeof detail.quantity === "number") fields.push(["Variación de unidades", detail.quantity]);
  if (detail.reason) fields.push(["Motivo", detail.reason]);

  return <section className={`panel audit-detail${event.result === "alerta" ? " audit-alert-detail" : ""}`} aria-labelledby="audit-detail-title">
    <div className="audit-detail-header">
      <div>
        <div className="eyebrow muted">EVENTO #{event.id}</div>
        <h2 ref={heading} tabIndex={-1} id="audit-detail-title">{actionName(event.action)}</h2>
      </div>
      <Outcome event={event} />
    </div>
    <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {event.result === "alerta" && <div className="audit-related">
      <h3>Rechazos que activaron la alerta</h3>
      {event.rejections?.length ?
        <ul className="audit-trigger-list">{event.rejections.map(rejection => (
          <li key={rejection.id}>
            <span><strong>{actionName(rejection.action)}</strong><small>{eventTime(rejection)} · {rejection.user_name}</small></span>
            {rejection.detail.http_status && <span className="audit-status audit-status--rechazado">HTTP {rejection.detail.http_status}</span>}
            <Link className="audit-event-link" to={eventUrl(rejection.id)}>Ver rechazo #{rejection.id} <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </li>
        ))}</ul> :
        <p>Esta alerta no tiene rechazos vinculados en el historial disponible.</p>}
    </div>}
    {event.alert_ids && event.alert_ids.length > 0 && <div className="audit-related">
      <h3>Alertas activadas</h3>
      <ul className="audit-alert-links">{event.alert_ids.map(id => (
        <li key={id}><Link className="audit-event-link" to={eventUrl(id)}>Ver alerta #{id} <ArrowUpRight size={14} aria-hidden="true" /></Link></li>
      ))}</ul>
    </div>}
    <div className="audit-detail-actions">
      <button type="button" className="secondary small" onClick={close}>Cerrar detalle</button>
    </div>
  </section>;
}

export function AuditWorkspace() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const result = params.get("resultado") || "";
  const eventId = params.get("evento");
  const page = Math.max(1, Number.parseInt(params.get("pagina") || "1", 10) || 1);
  const query = new URLSearchParams({ q, result, page: String(page) });
  const list = useLoad("/admin/audit?" + query);
  const selection = useLoad(eventId ? "/admin/audit/" + encodeURIComponent(eventId) : null);
  const alerts = useLoad(eventId ? null : "/admin/audit?result=alerta");
  const latest: AuditEvent | undefined = alerts.data?.items[0];

  function eventUrl(id: number) {
    const url = new URLSearchParams(params);
    url.set("evento", String(id));
    return "?" + url;
  }

  function update(changes: Record<string, string>) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
      return next;
    }, { replace: !("evento" in changes) });
  }

  return <div className="audit-workspace">
    <div className="admin-page-title">
      <div><div className="eyebrow muted">ADMINISTRACIÓN</div><h1>Auditoría de operaciones</h1>
        <p>Consulta quién realizó una operación y la decisión que registró el servidor.</p></div>
      <div className="audit-latest-actions">
        <button type="button" className="button secondary small" onClick={() => { list.reload(); if (eventId) selection.reload(); else alerts.reload(); }}>
          <RefreshCw size={16} aria-hidden="true" /> Actualizar
        </button>
      </div>
    </div>
    {!eventId && <section className="panel audit-latest" aria-labelledby="audit-latest-title">
      <Bell size={21} aria-hidden="true" />
      <div>
        <h2 id="audit-latest-title">Alertas de seguridad</h2>
        {alerts.loading ? <p>Consultando alertas…</p> : alerts.error ? <p role="alert">{alerts.error}</p> : latest ?
          <p><strong>{actionName(latest.action)}</strong> · {latest.user_name} · {eventTime(latest)}</p> :
          <p>Aún no hay alertas registradas.</p>}
      </div>
      {latest && !alerts.loading && !alerts.error && <div className="audit-latest-actions">
        <Link className="button secondary small" to={eventUrl(latest.id)}>Abrir última alerta #{latest.id}</Link>
        {result !== "alerta" && <button type="button" className="secondary small" onClick={() => update({ resultado: "alerta", q: "", pagina: "" })}>Filtrar alertas</button>}
      </div>}
    </section>}
    {eventId && (
      selection.loading ? <Loading /> : selection.error ?
        <div className="audit-selection-error"><ErrorBox message={selection.error} /><button type="button" className="secondary small" onClick={() => update({ evento: "" })}>Cerrar detalle</button></div> :
        selection.data?.id === Number(eventId) && <Detail event={selection.data} close={() => update({ evento: "" })} eventUrl={eventUrl} />
    )}
    <section className="panel audit-list" aria-labelledby="audit-list-title">
      <div className="audit-list-heading"><ShieldCheck size={19} aria-hidden="true" /><h2 id="audit-list-title">Bitácora</h2></div>
      <div className="audit-filters">
        <label><span>Buscar por cuenta, acción o registro</span><div className="audit-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" maxLength={100} value={q} placeholder="Buscar en la bitácora" onChange={e => update({ q: e.target.value, pagina: "" })} />
        </div></label>
        <div className="audit-filter-field"><label htmlFor="audit-result">Resultado</label><select id="audit-result" value={result} onChange={e => update({ resultado: e.target.value, pagina: "" })}>
          <option value="">Todos los resultados</option>
          {Object.entries(outcomes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></div>
      </div>
      {list.loading ? <Loading /> : list.error ? <ErrorBox message={list.error} /> : !list.data?.total ?
        <Empty title="No se encontraron eventos" text="Prueba con otro resultado o término de búsqueda." /> :
        <>
          <div className="audit-table-wrap"><table className="admin-table audit-table">
            <thead><tr><th scope="col">Fecha y hora (Lima)</th><th scope="col">Acción</th><th scope="col">Cuenta / rol</th><th scope="col">Resultado</th><th scope="col">Evento</th></tr></thead>
            <tbody>{list.data.items.map((event: AuditEvent) => {
              return <tr key={event.id} className={event.id === Number(eventId) ? "audit-selected" : undefined}>
                <td>{eventTime(event)}</td><td><strong>{actionName(event.action)}</strong><small>{areas[event.entity] || event.entity}</small></td>
                <td>{event.user_name}{event.detail.role && <small>{roles[event.detail.role] || event.detail.role}</small>}</td><td><Outcome event={event} /></td>
                <td><Link className="audit-event-link" to={eventUrl(event.id)} aria-current={event.id === Number(eventId) ? "true" : undefined} aria-label={`Ver evento ${event.id}`}>#{event.id} <ArrowUpRight size={14} aria-hidden="true" /></Link></td>
              </tr>;
            })}</tbody>
          </table></div>
          <Pagination page={list.data.page} total={list.data.total} pages={list.data.pages} onChange={(n: number) => update({ pagina: String(n) })} />
        </>}
    </section>
  </div>;
}
