# Rediseño de la app: Sobres + Calendario + Notas rápidas

Diseño aprobado por Ari (30 nov 2026). Las maquetas están en esta carpeta:

- `pantallas-principales.dc.html`: las 7 pantallas principales (Sobres, Nota rápida, Calendario, Agregar al calendario, Juntos, Sobre de la casa, Más).
- `deudas-y-notas.dc.html`: deudas y préstamos, el descuento entre Ari y Fabi, lo que ve Fabi y cómo se acomodan las notas.
- `metas.dc.html`: metas de ahorro (varias, mías y con Fabi), una meta por dentro, nueva meta y repartir el salario entre metas.

Esos archivos son HTML de un lienzo de diseño (usan `support.js`, que no está aquí). No se abren solos en el navegador: léalos como referencia de textos, colores, tamaños y orden de los elementos. Los montos de ejemplo están en `renderVals()`.

**Regla general:** la app ya existe (React + Vite + Firebase + Capacitor). Se cambia la cara y se agregan funciones; se reutilizan los datos, tipos y reglas que ya hay en `src/`. No borrar datos de los usuarios.

## 1. Estilo

- Fuentes: **Space Grotesk** (títulos y montos, 700) e **Inter** (texto, 500 a 700).
- Fondo blanco `#FFFFFF`, texto `#1E1B18`, texto suave `#5E5850`, bordes suaves `#EEE9E2`, fondo de campos `#F4F1EC`.
- Sobres (fondo / solapa):
  - Fijos `#FFE3BF` / `#FFD59E`
  - Transporte `#CDEBDD` / `#B3DFCB`
  - Extras `#FFD6DD` / `#F9BFCA`
  - Casa juntos `#D9E0FF` / `#C3CDFF`
  - Libre `#F1EEE9`
- Un sobre es una tarjeta con radio 18 px y una **solapa** arriba: un triángulo hecho con `clip-path: polygon(0 0,100% 0,50% 100%)` del color de la solapa.
- Fabi: `#5562D9`. A favor (me deben): `#1F6B48` sobre `#EEF6F1`. En contra (debo): `#A3341C` sobre `#FFE9E2`.
- Calendario, puntos de color: Pago `#E39A3B`, Mandado `#2E9B67`, Con Fabi `#5562D9`. Los días de salario llevan borde negro.
- Barra de abajo flotante, negra, con forma de píldora: Sobres · Calendario · **+** (amarillo `#FFD59E`, abre la nota rápida) · Juntos · Más.
- Botones grandes (mínimo 44 px de alto), con forma de píldora. Sin emojis. Montos en colones con punto de miles (`₡26.168`).

## 2. Pantallas

1. **Sobres (inicio):** mes, "Entró ₡X", caja "Libre, sin sobre" con botón Repartir, grilla 2×2 de sobres (nombre, "₡X quedan de ₡Y" y barrita), "Próximos días" sacado del calendario, y barra de **nota rápida** fija arriba del menú.
2. **Nota rápida:** el usuario escribe una línea y la app **siempre muestra una tarjeta "Así lo anoto"** antes de guardar (qué es, monto, sobre, si es a medias, cuánto le toca a cada uno, quién debe). Botones Anotar / Cambiar. Arriba de la línea, atajos: `bus 425`, `uber 2500`, `a medias`, `pagó Fabi`.
3. **Calendario:** mes en grilla (lunes primero) con los puntos de color. Al tocar un día se ve su detalle; un evento de compras muestra su lista con checks y el botón "Ya compramos → anotar gasto", que abre la nota rápida ya llenada.
4. **Agregar al calendario:** tipo (Pago / Mandado / Con Fabi), nombre, día, hora, lista de compras, presupuesto, cómo se paga (mío / a medias) y "Avisarnos a los dos".
5. **Juntos:** arriba el saldo neto con Fabi y el botón Saldar, los sobres compartidos (Casa, Gastado juntos) y las notas de los dos como un chat (las de Ari a la derecha en negro, las de Fabi a la izquierda en `#5562D9`, cada una con su confirmación gris).
6. **Sobre de la casa:** meta, cuánto llevan, barra partida Ari/Fabi, en qué mes llegan al ritmo actual, historial mensual de Ari, y "Cuando vivamos juntos" (alquiler, luz y agua, internet, súper) con "+ monto". Usar `Grupo.meta` y `Aporte` (ya existen).
7. **Más:** cuentas, plantilla de sobres del mes, préstamos (me deben / debo) y ajustes (días de pago, avisos, Fabi conectado).
8. **Deudas** (pantallas de `deudas-y-notas.dc.html`):
   - Lista por persona, cada una con su neto y sus motivos.
   - "Nuevo préstamo": Yo presté / Me prestaron, quién, **para qué**, monto, fecha de pago, de una vez o en partes.
   - "Con Fabi": la cuenta a la vista ("Usted le debe ₡20.000 / Fabi le debe ₡5.500 / se descuentan ₡5.500 / Queda: usted le debe ₡14.500"), "Cómo se fue descontando" con el saldo después de cada movimiento, y Pagar todo / Abonar.
   - "Lo que ve Fabi": lo mismo al revés, más un aviso "Ari anotó…" con **Está bien / No es así**.
9. **Metas de ahorro** (`metas.dc.html`):
   - **Mis metas:** total ahorrado en todas, sección "Con Fabi" (la casa; barra partida Ari/Fabi) y sección "Mías". Cada meta es una alcancía con forma de sobre y color propio: cuánto lleva, de cuánto, para cuándo, cuánto apartar por quincena y una etiqueta de estado (Va bien / A tiempo / Atrasada / En pausa).
   - **Una meta por dentro:** avance, si va a tiempo y cuánto apartar por quincena, Poner plata / Sacar (al sacar se pide el motivo), el interruptor "Apartar sola cada quincena" y los movimientos.
   - **Nueva meta:** nombre, color, monto, cuánto tiene ya, para cuándo (3 meses / 6 meses / 1 año / sin fecha), mía o con Fabi. Antes de crearla, la app calcula cuánto toca por quincena y **avisa si no alcanza con lo libre**, proponiendo otra fecha.
   - **Repartir el salario:** cuando entra el salario, propone cuánto poner en cada meta (con − y +), muestra lo libre de la quincena, lo que va a metas y lo que queda. Nunca deja lo libre en negativo: lo que no alcanza deja la meta "En pausa".
   - Entrada desde Sobres: el botón **Repartir** de "Libre" abre esta pantalla, y debajo de los sobres va una fila "Mis metas".
10. **Notas:** historial de todas las notas, cada una con su etiqueta "→ dónde se guardó". Tocar una nota permite cambiarla o deshacerla.

## 3. Cómo funciona

### Nota rápida: interpretar la línea

La interpretación va en un módulo puro, `src/notas.ts`, con pruebas en `src/notas.test.ts` (vitest). No usar IA ni internet: son reglas. Devuelve un borrador que la tarjeta muestra; **nada se guarda sin que el usuario toque Anotar**.

| Ejemplo | Resultado |
|---|---|
| `bus 425`, `uber 2500` | gasto en el sobre Transporte |
| `almuerzo 3500` | gasto; el sobre se adivina por palabra clave, si no Extras |
| `súper 18400 a medias` | gasto del grupo; pagó Ari; se divide a la mitad; Fabi le debe 9.200 |
| `fabi pagó cena 12000 a medias` | gasto del grupo; pagó Fabi; Ari le debe 6.000 |
| `fabi me prestó 20000 concierto` | deuda: Ari le debe a Fabi; motivo "concierto" |
| `le presté 10000 a mamá técnico` | préstamo: Mamá le debe a Ari; motivo "técnico" |
| `pagué el cel` | busca el renglón fijo "Cel" del mes y le pone el check |
| `ahorro casa 60000` | aporte al ahorro del grupo |
| `ahorro viaje 10000`, `saqué 5000 de emergencias` | aporte o retiro de esa meta (el nombre se busca entre las metas) |
| `sábado súper con fabi` | evento en el calendario, tipo Con Fabi |

- Montos: aceptar `18400`, `18.400` y `18,400`.
- Las palabras de los sobres y los nombres de las personas salen de los datos del usuario.
- Si la línea es ambigua (por ejemplo `fabi 5000`), la tarjeta pregunta con botones (Me prestó / Le presté / A medias) en vez de adivinar.

### Deudas y descuento automático

- Una sola cuenta por persona. Los gastos a medias (`Gasto` + `partes`), los préstamos (`Prestamo`, al que hay que agregarle `motivo` y la persona) y los pagos (`PagoGrupo`) suman en el mismo saldo.
- **Neto = lo que la otra persona me debe − lo que yo le debo.** Se muestra siempre con su desglose. Cuando el neto cruza cero, el texto se da vuelta solo ("Usted le debe" ↔ "Fabi le debe"). Con neto 0 se muestra "Quedan a mano".
- Si la persona tiene cuenta y está en el grupo (Fabi), ve la misma deuda reflejada desde su lado y recibe el aviso para confirmarla o rechazarla. Una deuda rechazada queda marcada para revisarla juntos, no se borra.
- Personas sin cuenta (Mamá, Josué): solo las ve quien las anotó (usar `Grupo.personas` o una lista personal).

### Metas

- Una colección de metas: nombre, color, monto, fecha opcional, dueño (personal o grupo) y movimientos (+ y −, con motivo).
- La meta de la casa es la que ya existe (`Grupo.meta` + `Aporte`): no duplicarla, mostrarla como una meta más.
- **Por quincena** = (monto − lo que lleva) ÷ quincenas que faltan hasta la fecha. Sin fecha: lo que el usuario elija.
- **Estado:** "A tiempo" si lo apartado hasta hoy alcanza al ritmo, "Atrasada" si no, y "En pausa" si este mes se apartó 0.
- Las metas personales son privadas; Fabi solo ve las metas "Con Fabi".

### Privacidad (no cambiar)

Fabi ve solo lo del grupo: deudas entre los dos, gastos a medias, ahorro de la casa y eventos "Con Fabi". **Nunca** ve los sobres, cuentas ni gastos personales de Ari. Revisar `firestore.rules` para cualquier colección nueva (notas, eventos del calendario).

## 4. Orden de trabajo

1. **Fase 1 (para diciembre):** estilo nuevo + barra de abajo, pantalla Sobres, nota rápida (`notas.ts` con pruebas), Juntos y deudas con descuento automático, Notas, y **Metas de ahorro** (con Repartir el salario).
2. **Fase 2:** Calendario y Agregar al calendario (colección de eventos, avisos con `@capacitor/local-notifications`, que ya está instalado), y "Ya compramos → anotar gasto".
3. **Fase 3:** planificación "Cuando vivamos juntos" dentro de la meta de la casa, y Más.

Después de cada fase correr `npm test` y `npm run build` antes de pedirle a Ari que la pruebe.
