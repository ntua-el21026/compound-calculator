import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

export function usePrinting() {
  const [printing, setPrinting] = useState(false)
  useEffect(() => {
    // The browser can capture the page before a resize or another render.
    function beforePrint() {
      flushSync(() => setPrinting(true))
    }
    function afterPrint() {
      setPrinting(false)
    }
    window.addEventListener('beforeprint', beforePrint)
    window.addEventListener('afterprint', afterPrint)
    return () => {
      window.removeEventListener('beforeprint', beforePrint)
      window.removeEventListener('afterprint', afterPrint)
    }
  }, [])

  return printing
}
