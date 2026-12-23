/**
 * Mês da data quando ele é diferente do mês do lançamento; nesse caso a pessoa escolhe em qual dos dois ele entra.
 * Enquanto o ano é digitado, o navegador informa datas como 0002-01-10, que são ignoradas.
 */
export function otherMonthOf(dueDate: string, month: string): string | null {
  const dateMonth = dueDate.slice(0, 7);
  return dateMonth >= "2000-01" && dateMonth !== month ? dateMonth : null;
}
