# Teclazo

Carrera de mecanografía online: crea una sala con código, tus amigos se unen, el host inicia la partida y gana quien termine el texto en menos tiempo.

Ver el [roadmap](ROADMAP.md) para lo que viene.

## Desarrollo

```bash
npm install
npm run dev
```

## Multijugador

Las salas usan Supabase Realtime (Broadcast + Presence), sin tablas ni cuentas.
El proyecto y la clave publishable están en `src/config.ts` (la clave es pública por diseño).
El host es quien entra primero a la sala; si se va, pasa al siguiente jugador.

## Despliegue

Cada push a `main` se publica en GitHub Pages con `.github/workflows/deploy.yml`.
Activa Pages una vez en *Settings → Pages → Source: GitHub Actions*.
