// Academic dates are entered in Peru (UTC-05), independently of the browser zone.
export function academicDeadline(date: string, time: string): string {
  const instant = new Date(`${date}T${time}:00-05:00`);

  if (!date || !time || Number.isNaN(instant.getTime())) {
    throw new Error("Indica una fecha y hora límite válidas.");
  }

  return instant.toISOString();
}

export function validateSemester(start: string, end: string, deadline: string) {
  if (!start || !end || !deadline) throw new Error("Completa las fechas del semestre.");

  if (start > end) throw new Error("La fecha de inicio no puede ser posterior al término.");

  if (deadline < end) throw new Error("La fecha límite no puede ser anterior al término en hora de Perú.");
}

export function todayLimaIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function addMonthsIso(isoDate: string, months = 4): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "";
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const totalMonths = year * 12 + monthIndex + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, maxDay);
  const mm = String(targetMonthIndex + 1).padStart(2, "0");
  const dd = String(targetDay).padStart(2, "0");
  return `${targetYear}-${mm}-${dd}`;
}

export function extractLimaDateAndTime(isoUtc: string): { date: string; time: string } {
  const instant = new Date(isoUtc);
  if (Number.isNaN(instant.getTime())) return { date: "", time: "23:59" };
  const lima = new Date(instant.getTime() - 5 * 60 * 60 * 1000);
  const iso = lima.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export function suggestSemesterName(isoStart: string): string {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(isoStart);
  if (!match) return "";
  const month = Number(match[2]);
  return `${match[1]}-${month <= 7 ? "I" : "II"}`;
}

export function plazoVigentePorHito<
  T extends { codigo: string; fecha_limite: string },
>(
  hitos: readonly T[],
  prorrogas:
    | readonly {
        alcance: string;
        hito_codigo: string;
        fecha_limite_nueva: string;
      }[]
    | null
    | undefined,
): T[] {
  if (!prorrogas?.length) return [...hitos];
  return hitos.map((hito) => {
    let vigente = hito.fecha_limite;
    for (const prorroga of prorrogas) {
      if (
        prorroga.alcance === "curso_semestre" &&
        prorroga.hito_codigo === hito.codigo &&
        Date.parse(prorroga.fecha_limite_nueva) > Date.parse(vigente)
      ) {
        vigente = prorroga.fecha_limite_nueva;
      }
    }
    return { ...hito, fecha_limite: vigente };
  });
}

export function formatAcademicDeadline(value: string) {
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima",
  }).format(new Date(value));
}
