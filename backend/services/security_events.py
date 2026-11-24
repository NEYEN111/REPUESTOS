"""Eventos de seguridad del aula, visibles en Gestión > Auditoría."""
from datetime import datetime, timedelta
import json
from backend.db import audit, is_postgres, now, rows, transaction

WINDOW_MINUTES = 10
REJECTION_THRESHOLD = 3

def record(action, route, user_id=None, *, status=None, method=None, role=None):
    # Solo plantillas de ruta del router y eventos internos; nunca entradas de formularios.
    stamp = datetime.fromisoformat(now())
    recent = (stamp - timedelta(minutes=WINDOW_MINUTES)).isoformat()
    with transaction() as conn:
        rejected = action in ("ingreso_rechazado", "permiso_denegado")
        if rejected and is_postgres():
            group = json.dumps(["roda-auditoria", route, action, user_id])
            conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", (group,))
        event_id = audit(conn, "seguridad", route, action, user_id, "usuario" if user_id else "sistema",
                         {"http_status": status, "method": method, "role": role})
        if not rejected:
            return event_id, None
        rejections = rows(conn, """SELECT id FROM audit WHERE entity='seguridad' AND
                       entity_id=? AND action=? AND created_at>=? AND COALESCE(user_id,0)=?
                       ORDER BY id DESC LIMIT ?""", (route, action, recent, user_id or 0, REJECTION_THRESHOLD))
        if len(rejections) < REJECTION_THRESHOLD:
            return event_id, None
        recent_alerts = rows(conn, """SELECT detail FROM audit WHERE entity='seguridad' AND entity_id=?
                       AND action='alerta_reiteracion' AND created_at>=? AND COALESCE(user_id,0)=?""",
                      (route, recent, user_id or 0))
        if any(json.loads(alert['detail']).get('evento') == action for alert in recent_alerts):
            return event_id, None
        alert_id = audit(conn, "seguridad", route, "alerta_reiteracion", user_id, "sistema",
                         {"evento": action, "ventana_minutos": WINDOW_MINUTES, "role": role,
                          "umbral": REJECTION_THRESHOLD, "responsable": "Administrador de RODA"})
        conn.executemany("INSERT INTO audit_alert_events(alert_id,event_id) VALUES(?,?)",
                         [(alert_id, row['id']) for row in rejections])
        return event_id, alert_id
