import { useEffect, DependencyList } from 'react'

export function useDebounceEffect(fn: () => void, waitTime: number, deps?: DependencyList) {
  useEffect(() => {
    const t = setTimeout(() => {
      fn.apply(undefined, [...(deps as [])])
    }, waitTime)

    return () => {
      clearTimeout(t)
    }
    // Deps are passed through by the caller, like useEffect itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
