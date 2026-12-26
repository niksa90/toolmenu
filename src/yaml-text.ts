/*
 * Names a server chose, in the scenario files toolmenu writes. A name is any string:
 * `123` and `null` read back as something else, `a: b` breaks the file, and one with a
 * newline would add steps of its own.
 */

/** A string as a YAML value or key: bare when it reads back as itself, quoted otherwise. */
export function yamlText(text: string): string {
  return /^[A-Za-z_][\w./-]*$/.test(text) && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(text) ? text : JSON.stringify(text);
}

/** A string inside a comment: on its line, whatever it holds. */
export function commentText(text: string): string {
  return /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(text) ? JSON.stringify(text).replace(/[\u007f-\u009f\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`) : text;
}
