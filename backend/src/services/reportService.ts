export interface ColumnDefinition<T = any> {
  header: string;
  key: keyof T | string;
  transform?: (val: any, row: T) => string;
}

export const reportService = {
  /**
   * Generates a CSV file buffer from an array of objects
   */
  generateCSV: <T = any>(data: T[], columns: ColumnDefinition<T>[]): string => {
    // Header row
    const headers = columns.map(col => escapeCSVValue(col.header)).join(',');
    
    // Body rows
    const rows = data.map(row => {
      return columns
        .map(col => {
          let val: any;
          if (typeof col.key === 'string' && col.key.includes('.')) {
            // Handle nested paths like 'student.name'
            const parts = col.key.split('.');
            val = parts.reduce((acc, part) => (acc as any)?.[part], row);
          } else {
            val = row[col.key as keyof T];
          }

          if (col.transform) {
            val = col.transform(val, row);
          }

          return escapeCSVValue(val);
        })
        .join(',');
    });

    return [headers, ...rows].join('\n');
  },
};

/**
 * Escapes values for safe CSV formatting (wrapping in quotes, doubling quotes if needed)
 */
function escapeCSVValue(val: any): string {
  if (val === null || val === undefined) {
    return '""';
  }
  
  let strVal = '';
  if (typeof val === 'object') {
    strVal = JSON.stringify(val);
  } else {
    strVal = String(val);
  }

  // Escape double quotes by doubling them
  const escaped = strVal.replace(/"/g, '""');
  
  // Wrap in double quotes if it contains comma, newline or quotes
  if (escaped.includes(',') || escaped.includes('\n') || escaped.includes('"')) {
    return `"${escaped}"`;
  }
  
  return `"${escaped}"`;
}
