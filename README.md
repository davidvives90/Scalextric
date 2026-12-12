# Control de carrera

App Android para cronometrar un Scalextric analógico. Un móvil hace de juez con la cámara en la línea de meta; el resto ve en directo vueltas, tiempos y velocidades (sincronizado con Supabase).

**Descargar el APK:** https://github.com/davidvives90/Scalextric/releases/latest/download/control-de-carrera.apk

Cada cambio en `main` compila un APK nuevo con GitHub Actions y lo publica en *Releases*.

## Firma fija (opcional)

Sin configurar nada, cada APK se firma con una clave temporal y para actualizar hay que desinstalar la versión anterior. Para poder instalar encima, añade en Settings → Secrets and variables → Actions:

- `KEYSTORE_BASE64`: tu keystore en base64 (alias `carrera`)
- `KEYSTORE_PASSWORD`: su contraseña
