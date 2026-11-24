"""Read-only administrative view of the audit log."""
from contextlib import closing
import json

from backend.db import connect, rows, one

OUTCOME = """CASE
    WHEN a.entity='seguridad' AND a.action IN ('ingreso_rechazado','permiso_denegado') THEN 'rechazado'
    WHEN a.entity='seguridad' AND a.action='ingreso_aceptado' THEN 'aceptado'
    WHEN a.entity='seguridad' AND a.action='alerta_reiteracion' THEN 'alerta'
    ELSE 'registrado'
END"""
SELECT = f"""SELECT a.id,a.created_at,a.entity,a.entity_id,a.action,a.actor,a.detail,
           COALESCE(u.name,'Sin cuenta asociada') AS user_name,{OUTCOME} AS result
           FROM audit a LEFT JOIN users u ON u.id=a.user_id"""
PUBLIC_DETAILS = {
    'seguridad': ('http_status','method','role','evento','ventana_minutos','responsable','umbral'),
    'inventory': ('kind','quantity','reason'),
}

def event_view(event):
    try:
        detail = json.loads(event.pop('detail') or '{}')
    except (ValueError, TypeError):
        detail = {}
    if not isinstance(detail, dict):
        detail = {}
    event['detail'] = {
        key: detail[key] for key in PUBLIC_DETAILS.get(event['entity'], ())
        if isinstance(detail.get(key), (str,int))
    }
    return event

def get_event(event_id):
    with closing(connect()) as conn:
        item = one(conn, SELECT + ' WHERE a.id=?', (event_id,))
        if item is None:
            return None
        event = event_view(item)
        if event['result'] == 'alerta':
            triggers = rows(conn, SELECT + """ JOIN audit_alert_events link ON link.event_id=a.id
                            WHERE link.alert_id=? ORDER BY a.id""", (event_id,))
            event['rejections'] = [event_view(row) for row in triggers]
        elif event['result'] == 'rechazado':
            event['alert_ids'] = [row['alert_id'] for row in rows(conn, """SELECT alert_id
                                  FROM audit_alert_events WHERE event_id=? ORDER BY alert_id DESC""", (event_id,))]
        return event

def list_events(query, result, page):
    conditions = []
    args = []
    query = query.strip()[:100]
    if query:
        term = '%' + query.lower().replace('!', '!!').replace('%', '!%').replace('_', '!_') + '%'
        conditions.append("""LOWER(COALESCE(u.name,'') || ' ' || a.entity || ' ' ||
                          a.entity_id || ' ' || a.action || ' ' || CAST(a.id AS TEXT)) LIKE ? ESCAPE '!'""")
        args.append(term)
    if result:
        if result not in {'aceptado','rechazado','alerta','registrado'}:
            raise ValueError('Selecciona un resultado de la lista.')
        conditions.append(f'{OUTCOME} = ?')
        args.append(result)
    where = ' WHERE ' + ' AND '.join(conditions) if conditions else ''
    limit = 15
    with closing(connect()) as conn:
        total = one(conn, 'SELECT COUNT(*) AS total FROM audit a LEFT JOIN users u ON u.id=a.user_id' + where, args)['total']
        pages = max(1, (total + limit - 1) // limit)
        page = min(pages, max(1, page))
        entries = rows(conn, SELECT + where + ' ORDER BY a.id DESC LIMIT ? OFFSET ?', [*args,limit,(page-1)*limit])
    return {'items':[event_view(entry) for entry in entries], 'total':total, 'page':page, 'pages':pages}
