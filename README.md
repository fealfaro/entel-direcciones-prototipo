# Prototipo Entel - Direcciones con IA

Prototipo desktop-style: lado izquierdo conversacional para ingresar direccion libre, lado derecho con los 5 campos normalizados:

- Region
- Comuna
- Calle
- Numero
- Depto/Casa/Oficina

## Ejecutar local

Como es una app estatica, puedes abrir `index.html` directamente o usar un server:

```bash
cd /Users/felipe/entel-direcciones-prototipo
python3 -m http.server 5500
```

Luego abre `http://localhost:5500`.

## Modo IA opcional (Claude + Cloudflare Worker)

1. Crea un Worker y pega el contenido de `cloudflare-worker.js`.
2. Configura secret:

```bash
wrangler secret put ANTHROPIC_API_KEY
```

3. Despliega el worker.
4. Copia la URL del endpoint y pegala en "URL backend (Cloudflare Worker)" de la app.

## Notas

- Si no hay endpoint configurado, la app usa un parser local por reglas.
- El parser IA retorna JSON con: `region`, `comuna`, `calle`, `numero`, `unidad`.
