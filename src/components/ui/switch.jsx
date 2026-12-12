import * as React from "react"
import * as SwitchPrimitives from "@radix-ui/react-switch"

import { cn } from "@/lib/utils"
import { switchKnobStyle, switchTrackStyle } from "@/components/ui/switchMetrics"

/**
 * One switch for the whole app. Size is inline so the mobile
 * `button { min-height: 44px }` rule cannot stretch the track.
 * Radix supplies role="switch", aria-checked, Space/Enter, and disabled.
 */
const Switch = React.forwardRef(({ className, checked, disabled, style, ...props }, ref) => (
  <SwitchPrimitives.Root
    checked={checked}
    disabled={disabled}
    className={cn("crm-switch", className)}
    style={{ ...switchTrackStyle(!!checked, !!disabled), ...style }}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb className="crm-switch-knob" style={switchKnobStyle(!!checked)} />
  </SwitchPrimitives.Root>
))
Switch.displayName = SwitchPrimitives.Root.displayName

export { Switch }
