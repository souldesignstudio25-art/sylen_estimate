import { z } from 'zod'
import { validatePhoneNumber } from '@/lib/utils/phone'
import type { CountryCode } from 'libphonenumber-js'

export const estimateSubmissionSchema = z.object({
  fullName: z
    .string()
    .min(2, { message: 'Name must be at least 2 characters.' })
    .max(100, { message: 'Name must be at most 100 characters.' })
    .regex(/^[\p{L}\s.'-]+$/u, { message: 'Please enter a valid full name.' }),
  propertyType: z.enum(['1 BHK', '2 BHK', '3 BHK', '4 BHK+'], {
    message: 'Please choose a valid property type.',
  }),
  projectType: z.enum(['new-space', 'whole-renovation', 'partial-renovation'], {
    message: 'Please select a valid project scope.',
  }),
  finishLevel: z.enum(['essential', 'premium', 'luxury'], {
    message: 'Please choose a valid finish level.',
  }),
  country: z.string().min(1, 'Country name is required.'),
  countryCode: z.string().length(2, 'Country ISO code must be 2 characters.'),
  mobileNumber: z.string().min(4, 'Mobile number is required.'),
}).superRefine((data, ctx) => {
  const validation = validatePhoneNumber(data.mobileNumber, data.countryCode as CountryCode)
  if (!validation.isValid) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: validation.error || 'Please enter a valid mobile number.',
      path: ['mobileNumber'],
    })
  }
})

export type EstimateSubmissionInput = z.infer<typeof estimateSubmissionSchema>
