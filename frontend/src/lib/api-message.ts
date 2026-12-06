interface ValidationIssue { loc?: Array<string | number>; msg?: string; type?: string }

const fieldLabels = new Map([
  ["inicio", "Fecha de inicio"],
  ["fin", "Fecha de término"],
  ["fecha_limite", "Fecha límite"],
  ["nombre", "Nombre"],
  ["email", "Correo institucional"],
  ["codigo", "Código"],
  ["ciclo", "Ciclo"],
  ["seccion", "Sección"],
]);

const validationMessages = new Map([
  ["missing", "Completa este campo."],
  ["string_type", "Ingresa un texto."],
  ["string_too_short", "El texto es demasiado corto."],
  ["string_too_long", "El texto es demasiado largo."],
  ["string_pattern_mismatch", "Usa el formato indicado."],
  ["int_type", "Ingresa un número entero."],
  ["int_parsing", "Ingresa un número entero."],
  ["float_parsing", "Ingresa un número válido."],
  ["date_from_datetime_parsing", "Ingresa una fecha válida."],
  ["date_parsing", "Ingresa una fecha válida."],
  ["datetime_from_date_parsing", "Ingresa una fecha y hora válidas."],
  ["datetime_parsing", "Ingresa una fecha y hora válidas."],
  ["timezone_aware", "Indica una fecha con zona horaria."],
  ["literal_error", "Selecciona un valor permitido."],
  ["enum", "Selecciona un valor permitido."],
]);

export function apiMessage(detail: string | ValidationIssue[] | null | undefined): string {
  if (Array.isArray(detail)) {
    return detail.map((issue) => {
      const field = issue.loc?.filter(part => part !== "body")
        .map(part => fieldLabels.get(String(part)) ?? "Campo").join(" · ");
      // Validators defined by the application supply their own message in Spanish.
      const businessMessage = issue.msg?.match(/^Value error, (.+)$/)?.[1];
      const message = validationMessages.get(issue.type ?? "") ?? businessMessage ?? "Revisa este campo.";

      return field ? `${field}: ${message}` : message;
    }).join(" ");
  }

  return detail || "No se pudo completar la solicitud. Vuelve a intentarlo.";
}
