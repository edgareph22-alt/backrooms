// ===================================================================
//  CONFIGURACIÓN DE CUENTAS EN LA NUBE Y PAGOS
//  Mientras SUPABASE_URL esté vacío, las cuentas se guardan SOLO en este navegador
//  (por eso se "borran" al abrir el juego en otro equipo). Mira LEEME-CUENTAS.md
// ===================================================================
export const SUPABASE_URL = '';        // ej: https://abcdxyz.supabase.co
export const SUPABASE_ANON_KEY = '';   // la clave "anon / public" del proyecto

// Enlaces de pago (Stripe Payment Link, Mercado Pago, PayPal.me...). Dejar vacío = sin pago real todavía.
export const PAYMENT_LINKS = {
    robot: '',                         // ej: https://buy.stripe.com/xxxxxxxx
};
