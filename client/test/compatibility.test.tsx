import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import Compatibility from '../src/Compatibility'
import { compatibilityColor } from '../src/compatibilityPresentation'

test.each([
 [0,'#C58A98'],[19,'#C58A98'],[19.99,'#C58A98'],[20,'#D4A18A'],[39.99,'#D4A18A'],
 [40,'#E6C35C'],[42,'#E6C35C'],[52,'#E6C35C'],[59.99,'#E6C35C'],[60,'#9AAE8C'],[79.99,'#9AAE8C'],[80,'#789B7D'],[100,'#789B7D'],
])('compatibility %s retains its numerical value, width, accessible value, and presentation range', (score,color)=>{
 const value=Number(score)
 expect(compatibilityColor(value)).toBe(color)
 render(<Compatibility score={value} name="Alex"/>)
 expect(screen.getByText(`${score}%`)).toBeInTheDocument()
 const bar=screen.getByRole('progressbar',{name:'Compatibility with Alex'})
 expect(bar).toHaveAttribute('aria-valuenow',String(score));expect(bar).toHaveAttribute('aria-valuemin','0');expect(bar).toHaveAttribute('aria-valuemax','100')
 expect(bar.firstChild).toHaveStyle({width:`${score}%`,backgroundColor:String(color)})
})
