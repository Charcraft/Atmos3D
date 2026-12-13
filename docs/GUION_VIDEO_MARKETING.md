# Guion — Video de Marketing: Atmos3D

- **Duración objetivo:** **4 minutos 15 segundos** *(requisito del profesor: mínimo 3 min, máximo 5 min — deja margen seguro de 45 segundos)*.
- **Formato recomendado:** 1080p, pantalla limpia de Atmos3D grabada con OBS Studio, música ambiental corporativa suave al 10–15% de volumen y cámara minimizada opcional en esquina inferior derecha (o aparición alternada en cámara).
- **Equipo:**
  - **Carlos M.** = Carlos de Jesús Martínez Pineda (253432)
  - **Carlos A.** = Carlos Alarcón Valencia
  > *(Nota: el anuncio indica "3 Integrantes". Si el profesor les pide un tercer integrante, divide las escenas 3 y 4 con esa persona; si les autoriza equipo de 2, este reparto funciona perfecto).*

---

## Preparación antes de grabar (2 minutos)
1. Ejecuta `.\start_local.ps1` (o abre la URL pública desplegada en AWS).
2. Ten abierto el navegador al 100% de zoom en pantalla completa (`F11`) en `/login`.
3. Silencia notificaciones de Windows.

---

## Escaleta y diálogos escena por escena

### Escena 1 — El Problema (0:00 – 0:45) · Habla: **Carlos M.**
- **En pantalla:** Mostrar brevemente `/login` (la portada visual oscura de Atmos3D) y luego entrar al Panel General (`/`).
- **Guion:**
  > "Cada día, millones de personas en ciudades rodeadas por montañas —como nuestro Valle de Tuxtla Gutiérrez— respiran partículas finas PM2.5, PM10 y gases contaminantes sin saber exactamente dónde se acumulan ni cómo el relieve atrapa la contaminación.
  >
  > El problema es que las estaciones de monitoreo solo miden en puntos aislados. ¿Qué pasa entre una estación y otra? ¿Dónde están realmente los focos críticos de riesgo?
  >
  > Para resolverlo creamos **Atmos3D**, una plataforma web de monitoreo e inteligencia ambiental que transforma lecturas puntuales en mapas de contaminación y modelos tridimensionales interactivos del terreno."

### Escena 2 — La Solución y Mapas Inteligentes (0:45 – 1:45) · Habla: **Carlos A.**
- **En pantalla:** Ir a **Mapas y zonas críticas** (`/mapa`). Cambiar entre contaminantes (`PM2.5` → `NO₂` → `O₃`), activar **Curvas de nivel**, **Gradiente ∇C** y **Mapa de calor**, y hacer clic en un pin de estación y en un foco crítico.
- **Guion:**
  > "Con Atmos3D, autoridades ambientales, analistas y ciudadanos pueden visualizar en segundos el estado del aire para seis contaminantes clave: PM2.5, PM10, dióxido de nitrógeno, dióxido de azufre, monóxido de carbono y ozono.
  >
  > A diferencia de un tablero convencional, Atmos3D integra dos métodos reales de interpolación espacial: **IDW** y **Kriging Ordinario**, impulsado por **Multiplicadores de Lagrange**. Así estimamos la concentración en toda la región, trazamos curvas de nivel y calculamos el gradiente que apunta directamente hacia las zonas críticas.
  >
  > Además, nuestra interfaz siempre distingue con total transparencia entre las **mediciones reales** de cada estación y la **superficie estimada por interpolación**, incluyendo la capa de incertidumbre o varianza de Kriging."

### Escena 3 — El Factor Diferenciador: Relieve 3D + Meteorología (1:45 – 2:45) · Habla: **Carlos M.**
- **En pantalla:** Ir a **Modelo 3D del terreno** (`/terreno-3d`). Rotar suavemente el relieve 3D del Valle de Tuxtla con el ratón, acercar las estaciones 3D, cambiar el modo de **Solo relieve** → **Híbrido (Relieve + Contaminante)** → **Vectores gradiente ∇C**. Luego abrir brevemente **Meteorología y viento** (`/meteorologia`) mostrando la gráfica de dispersión `r = -0.7166`.
- **Guion:**
  > "La contaminación no se comporta igual en un valle cerrado que en una cima. Por eso Atmos3D procesa Modelos Digitales de Elevación para generar el **terreno tridimensional interactivo** directamente en el navegador.
  >
  > Puedes rotar, acercar y superponer el mapa de contaminación y las estaciones sobre el relieve real, entendiendo al instante por qué el valle concentra contaminantes mientras las zonas elevadas se mantienen limpias.
  >
  > Y al cruzar estos datos con temperatura, velocidad y dirección del viento, Atmos3D revela correlaciones físicas reales —como cómo el viento dispersa las partículas finas en cuestión de horas."

### Escena 4 — Decisiones Basadas en Datos, Seguridad y Reportes (2:45 – 3:40) · Habla: **Carlos A.**
- **En pantalla:** Recorrer rápido **Análisis temporal** (`/comparacion`) mostrando la comparación entre 3 fechas, luego **Reportes PDF / CSV** (`/reportes`) descargando un PDF y mostrándolo abierto, y por último **Administración y umbrales** (`/admin`) mostrando los 4 roles.
- **Guion:**
  > "Tomar decisiones ambientales exige comparar el pasado con el presente. En Atmos3D puedes analizar tendencias por día, semana, mes o año, y comparar múltiples fechas estación por estación para medir el impacto de contingencias o políticas públicas.
  >
  > Todo está protegido con control de acceso por roles —Administrador, Técnico Ambiental, Analista y Usuario de Consulta—, validación automática de rangos, importación masiva desde Excel, CSV y GeoJSON, y exportación instantánea de mapas y reportes ejecutivos en **PDF y PNG**."

### Escena 5 — Cierre y Llamado a la Acción (3:40 – 4:15) · Habla: **Carlos M.**
- **En pantalla:** Volver a `/terreno-3d` girando suavemente el modelo 3D iluminado (o portada con el logo `A3 Atmos3D`).
- **Guion:**
  > "Atmos3D combina ingeniería de software en la nube sobre AWS con el poder matemático del Cálculo de Varias Variables para convertir datos invisibles en decisiones claras que protegen la salud pública.
  >
  > Somos **Carlos de Jesús Martínez Pineda** y **Carlos Alarcón Valencia**, estudiantes de la Universidad Politécnica de Chiapas. **Atmos3D: ciencia, precisión espacial y aire más limpio para nuestra región.** Gracias por ver."

---

## Checklist rápido antes de subir el Video de Marketing
- [ ] Duración final entre **3:00 y 5:00 minutos**.
- [ ] Audio claro y sin ruido de fondo.
- [ ] Se vieron en acción: mapa 2D con interpolación, modelo 3D rotando, comparación temporal y reporte PDF.
