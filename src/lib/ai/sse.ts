/** Incremental parser for server-sent events: feed it text chunks however the network splits them. */
export function createEventParser(onData: (data: string) => void) {
  let buffer = '';
  let data: string[] = [];
  const line = (text: string) => {
    if (!text) {
      if (data.length) onData(data.join('\n'));
      data = [];
    } else if (text.startsWith('data:')) data.push(text.slice(5).replace(/^ /, ''));
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      // Hold a trailing \r back: its \n may be at the start of the next chunk.
      const lines = buffer.split(/\r\n|\n|\r(?!$)/);
      buffer = lines.pop()!;
      lines.forEach(line);
    },
    end() {
      line(buffer.replace(/\r$/, ''));
      line('');
      buffer = '';
    },
  };
}
