// Genera bovedas.js. Uso: node crear-bovedas.js
// Todo es de ejemplo. En una app real, las claves y el contenido nunca van en el repositorio.
const fs = require("fs"), B = require("./boveda.js");
const BRECHAS = [
  { id: "persona", por: "Engañar a una persona", halla: "Cuentas del banco", clave: "farolviejoñandu", txt: "Cuenta de proveedores: 000-555-01\nCuenta de sueldos: 000-555-02", falta: "Si la persona engañada también entrega esta clave, se abre. La clave nunca se dicta por teléfono ni mensaje." },
  { id: "sesion", por: "Robar una sesión iniciada", halla: "Datos de clientes", clave: "lunaquebradazul", txt: "Ana Soto · teléfono 555-0101\nLuis Rojas · teléfono 555-0102", falta: "Si la bandeja estaba abierta en ese momento, la ve. Por eso se cierra sola al minuto." },
  { id: "proveedor", por: "Un proveedor o librería", halla: "Claves de otros servicios", clave: "puentedecobrefirme", txt: "Mensajería: token-de-ejemplo-1\nMapas: token-de-ejemplo-2", falta: "Una librería infectada puede leer lo que escribes. Hay que fijar versiones y revisar paquetes nuevos." },
  { id: "escalar", por: "Una cuenta pequeña que sube a administrador", halla: "Lista de administradores", clave: "girasolnocturnomapa", txt: "Administrador principal: cuenta A\nAdministrador de respaldo: cuenta B", falta: "Cada cuenta debe tener el mínimo permiso, para que no llegue hasta aquí." },
  { id: "falla", por: "Una falla que nadie conoce", halla: "Base de datos completa", clave: "trenfantasmabrujula", txt: "Clientes: 1.240\nPedidos abiertos: 87", falta: "El hacker se lleva la copia y prueba claves sin límite. Solo lo frena una clave larga." },
  { id: "adentro", por: "Alguien de adentro o un agente de IA", halla: "Exportación de clientes", clave: "ceramicayviolines", txt: "Archivo: clientes-enero\nFilas: 1.240", falta: "Quien conoce la clave puede abrirla. Hay que registrar cada apertura y cambiarla cuando alguien se va." },
  { id: "descuido", por: "Un descuido de configuración", halla: "Copia de seguridad vieja", clave: "montañadeplumagris", txt: "Copia del 3 de marzo\nContiene: clientes y pedidos", falta: "Aquí es donde mejor funciona: la copia olvidada queda ilegible." },
  { id: "trampa", por: "Usar la app con trampa", halla: "Aprobar devoluciones", clave: "relojdearenaximple", txt: "Devolución 301: espera aprobación\nDevolución 302: espera aprobación", falta: "La clave protege la aprobación, pero el servidor igual debe revisar montos y repeticiones." },
  { id: "telefono", por: "El teléfono o correo del administrador", halla: "Códigos de recuperación", clave: "kiwisobrehielowalter", txt: "Código de respaldo 1: EJEMPLO-A\nCódigo de respaldo 2: EJEMPLO-B", falta: "Un programa espía puede grabar la clave al escribirla. Conviene pedir también huella o rostro." },
  { id: "trafico", por: "Tumbar la app con tráfico", falta: "Aquí una clave no sirve: el hacker no quiere ver nada, solo que la app se caiga. Se frena con un filtro de tráfico y un tope de gasto." }
];
(async () => {
  for (const b of BRECHAS) if (b.clave) { b.sellado = await B.sellar(b.id, b.clave, b.txt); delete b.txt; }
  const bandeja = B.codificar(fs.readFileSync(__dirname + "/bandeja.html", "utf8").replace(/\n/g, ""));
  fs.writeFileSync(__dirname + "/bovedas.js", "// Archivo generado por crear-bovedas.js. Claves y contenido de ejemplo.\nconst BANDEJA = " + JSON.stringify(bandeja) + ";\nconst BRECHAS = " + JSON.stringify(BRECHAS, null, 1) + ";\n");
})();
