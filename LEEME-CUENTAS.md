# Cuentas en la nube y pago real

Sin configurar, las cuentas viven en el navegador (por eso se borraban al cambiar de equipo).
Mientras tanto: **RESPALDAR CUENTA** (menú) copia un código y **IMPORTAR CUENTA** (login) lo pega en el otro equipo.

## Activar cuentas que funcionan en cualquier equipo (Supabase)
1. Crea un proyecto en supabase.com (o activa Lovable Cloud, que usa Supabase).
2. SQL Editor → pega y ejecuta `supabase.sql`.
3. Authentication → Providers → Email: desactiva "Confirm email".
4. Copia *Project URL* y la clave *anon public* en `config.js`.
La contraseña mínima pasa a 6 caracteres y ya no se guarda en texto plano en el navegador.

## Pago con dinero real (Centinela de Bronce)
1. Crea un Payment Link (Stripe, Mercado Pago, etc.) y ponlo en `PAYMENT_LINKS.robot` de `config.js`.
2. Cuando se confirme un pago, inserta en la tabla `purchases` (user_id, item='robot') con un webhook o a mano desde Supabase.
   El navegador no puede desbloquearla solo: así nadie se la regala editando el código.
