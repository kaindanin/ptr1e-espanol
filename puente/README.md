# Puente privado de actualizaciones PTR 1e

Requiere Node.js 22.2 o posterior y Git con acceso de lectura al repositorio privado por medio del gestor de credenciales del usuario que ejecuta Foundry. Ejecuta `node --test bridge.test.mjs` y luego `node bridge.mjs` en SERVIDOR. El proceso escucha en 127.0.0.1:39137.

En la instalación de prueba, añade al module.json del módulo 0.1.0 el campo `"manifest": "http://127.0.0.1:39137/ptr1e/module.json"`. Reinicia esa instancia si ya estaba iniciada y usa el botón Actualizar del módulo. Comprueba la versión resultante y abre Absol. El ZIP generado incluye las URLs locales para futuras actualizaciones. La prerelease de GitHub sigue disponible para instalación manual.

El puente usa las etiquetas `vX.Y.Z-beta.N`. La primera es `v0.2.0-beta.1`. La caché dura hasta que se reinicia el proceso. Si Git falla al arrancar y la caché está vacía, el puente devuelve HTTP 503 hasta recuperar el acceso. Para revertir en la instancia de prueba, detén el puente y restaura tu copia del módulo anterior.
