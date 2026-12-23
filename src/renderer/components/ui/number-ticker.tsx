import { useEffect, useRef, type ComponentPropsWithoutRef } from "react"
import { useInView, useMotionValue, useReducedMotion, useSpring } from "motion/react"

import { cn } from "@/lib/utils"

interface NumberTickerProps extends ComponentPropsWithoutRef<"span"> {
  /** The value to count to. */
  value: number
  /** The value to start counting from. */
  startValue?: number
  /** The direction to count in. */
  direction?: "up" | "down"
  /** The delay before counting. */
  delay?: number
  /** The number of decimal places to show. */
  decimalPlaces?: number
}

function formatNumber(value: number, decimalPlaces: number) {
  return Intl.NumberFormat(undefined, {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(Number(value.toFixed(decimalPlaces)))
}

export function NumberTicker({
  value,
  startValue = 0,
  direction = "up",
  delay = 0,
  className,
  decimalPlaces = 0,
  ...props
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const prefersReducedMotion = useReducedMotion()
  const finalValue = direction === "down" ? startValue : value
  const initialValue = prefersReducedMotion
    ? finalValue
    : direction === "down"
      ? value
      : startValue
  const motionValue = useMotionValue(initialValue)
  const springValue = useSpring(motionValue, {
    // Tuned from the registry default (60 / 100) so a stat settles in about 300ms
    // instead of showing a wrong value for a couple of seconds.
    damping: 50,
    stiffness: 600,
  })
  const isInView = useInView(ref, { once: true, margin: "0px" })

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null

    if (prefersReducedMotion) {
      // jump() moves the spring along with it, so nothing is seen counting.
      motionValue.jump(finalValue)
      springValue.jump(finalValue)
    } else if (isInView) {
      timer = setTimeout(() => {
        motionValue.set(finalValue)
      }, delay * 1000)
    }

    return () => {
      if (timer !== null) {
        clearTimeout(timer)
      }
    }
  }, [motionValue, springValue, isInView, delay, finalValue, prefersReducedMotion])

  useEffect(
    () =>
      springValue.on("change", (latest) => {
        if (ref.current) {
          ref.current.textContent = formatNumber(latest, decimalPlaces)
        }
      }),
    [springValue, decimalPlaces]
  )

  return (
    <span
      ref={ref}
      className={cn(
        "inline-block tracking-wider tabular-nums",
        className
      )}
      {...props}
    >
      {formatNumber(initialValue, decimalPlaces)}
    </span>
  )
}
