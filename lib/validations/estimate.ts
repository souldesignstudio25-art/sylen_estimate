import { z } from 'zod'
import { validatePhoneNumber } from '@/lib/utils/phone'
import type { CountryCode } from 'libphonenumber-js'
import { CUSTOM_SPACE_IDS } from '@/lib/spaces/defaults'

export const estimateSubmissionSchema = z
  .object({
    fullName: z
      .string()
      .min(2, { message: 'Name must be at least 2 characters.' })
      .max(100, { message: 'Name must be at most 100 characters.' })
      .regex(/^[\p{L}\s.'-]+$/u, { message: 'Please enter a valid full name.' }),
    country: z.string().min(1, 'Country name is required.'),
    countryCode: z.string().length(2, 'Country ISO code must be 2 characters.'),
    mobileNumber: z.string().min(4, 'Mobile number is required.'),
    projectCategory: z.enum(['interior', 'exterior']).default('interior'),
    spaceSelectionMode: z.enum(['standard', 'custom']).optional(),
    propertyType: z.enum(['1 BHK', '2 BHK', '3 BHK', '4 BHK+']).optional(),
    selectedSpaces: z.array(z.enum(CUSTOM_SPACE_IDS as [string, ...string[]])).optional(),
    projectType: z.enum(['new-space', 'whole-renovation', 'partial-renovation']).optional(),
    exteriorType: z
      .enum(['facade-elevation', 'villa-exterior', 'landscape-outdoor', 'structural-extension'])
      .optional(),
    exteriorScope: z
      .enum(['elevation-aesthetic', 'comprehensive-renovation', 'full-construction'])
      .optional(),
    finishLevel: z.enum(['essential', 'premium', 'luxury'], {
      message: 'Please choose a valid finish level.',
    }),
  })
  .superRefine((data, ctx) => {
    // Phone validation
    const validation = validatePhoneNumber(data.mobileNumber, data.countryCode as CountryCode)
    if (!validation.isValid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: validation.error || 'Please enter a valid mobile number.',
        path: ['mobileNumber'],
      })
    }

    // Interior validation
    if (data.projectCategory === 'interior') {
      if (!data.projectType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please select a project scope.',
          path: ['projectType'],
        })
      }
      if (data.spaceSelectionMode === 'custom') {
        if (!data.selectedSpaces || data.selectedSpaces.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Please select at least one space to customize.',
            path: ['selectedSpaces'],
          })
        }
      } else {
        if (!data.propertyType) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Please choose a property type.',
            path: ['propertyType'],
          })
        }
      }
    }

    // Exterior validation
    if (data.projectCategory === 'exterior') {
      if (!data.exteriorType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please select an exterior project type.',
          path: ['exteriorType'],
        })
      }
      if (!data.exteriorScope) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please select an exterior scope.',
          path: ['exteriorScope'],
        })
      }
    }
  })

export type EstimateSubmissionInput = z.infer<typeof estimateSubmissionSchema>
