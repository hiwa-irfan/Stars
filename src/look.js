/* The chosen colours, put in place before anything shows */
try { const s = localStorage.getItem('stars-look'); if (s) document.documentElement.style.cssText = s; } catch {}
