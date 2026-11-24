"""Run the classroom with a dedicated SQLite database and two practice accounts."""
import os
from pathlib import Path
from tempfile import gettempdir

import uvicorn

ROOT = Path(__file__).resolve().parent
DATABASE = Path(gettempdir()) / 'roda-aula' / 'aula.sqlite'
ACCOUNTS = {
    'admin': ('Administrador del aula', 'AULA_ADMIN_PASSWORD'),
    'cliente': ('Cliente del aula', 'AULA_CLIENTE_PASSWORD'),
}


def prepare():
    codes = {role: os.environ.get(key, '') for role, (_, key) in ACCOUNTS.items()}
    if min(map(len, codes.values())) < 14 or len(set(codes.values())) != len(ACCOUNTS):
        raise SystemExit('Configura dos contraseñas distintas para las cuentas del aula.')
    if (ROOT / '.env').exists():
        raise SystemExit('El servicio del aula no admite archivos .env.')

    os.environ.update(
        RODA_AULA='1',
        RODA_FORCE_SQLITE='1',
        DATABASE_PATH=str(DATABASE),
        ASSISTANT_ENABLED='false',
        DEMO_ACCESS_ENABLED='false',
    )
    from backend import db
    from backend.services import customers, inventory

    if db.is_postgres() or db.DB.resolve() != DATABASE.resolve():
        raise SystemExit('No se pudo aislar la base de datos del aula.')
    db.init_db()
    with db.transaction() as conn:
        for role, (name, _) in ACCOUNTS.items():
            email = f'{role}@aula.test'
            account = db.one(conn, 'SELECT id,password_hash FROM users WHERE email=?', (email,))
            if account is None:
                conn.execute(
                    'INSERT INTO users(name,email,password_hash,role,consent_at,created_at) VALUES(?,?,?,?,?,?)',
                    (name, email, customers.password_hash(codes[role]), role, db.now(), db.now()),
                )
            elif not customers.verify(codes[role], account['password_hash']):
                conn.execute('UPDATE users SET password_hash=? WHERE id=?',
                             (customers.password_hash(codes[role]), account['id']))
                conn.execute('DELETE FROM sessions WHERE user_id=?', (account['id'],))

        if not db.one(conn, "SELECT id FROM products WHERE sku='AUD-FIL-01'"):
            brand = conn.execute("INSERT INTO brands(name) VALUES('Marca Aula')").lastrowid
            category = conn.execute(
                "INSERT INTO categories(name,slug,image) VALUES('Filtros de aceite','filtros-de-aceite','')",
            ).lastrowid
            product = conn.execute(
                """INSERT INTO products(id,sku,name,brand_id,category_id,price_cents,cost_cents,
                                        minimum,universal,description,created_at)
                   VALUES(1,'AUD-FIL-01','Filtro de aceite de práctica',?,?,3500,1900,3,1,
                          'Producto ficticio del aula de auditoría.',?)""",
                (brand, category, db.now()),
            ).lastrowid
            inventory.move(conn, product, 10, kind='ingreso', reason='Saldo de apertura del aula', actor='sistema')


if __name__ == '__main__':
    prepare()
    uvicorn.run('backend.app:app', host='0.0.0.0', port=int(os.environ.get('PORT', '8000')), access_log=False)
