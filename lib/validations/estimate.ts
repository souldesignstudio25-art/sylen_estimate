import { z } from 'zod'
import { validatePhoneNumber } from '@/lib/utils/phone'
import type { CountryCode } from 'libphonenumber-js'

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
    email: z.string().email('Please enter a valid email address.').optional().or(z.literal('')),
    idempotencyKey: z.string().max(128).optional(),
    projectCategory: z.enum(['interior', 'exterior']).default('interior'),
    
    // Interior options
    spaceSelectionMode: z.enum(['standard', 'custom']).optional(),
    propertyType: z.enum(['1 BHK', '2 BHK', '3 BHK', '4 BHK+']).optional(),
    selectedSpaces: z.array(z.string().min(1).max(64)).optional(),
    interiorRoomQuantities: z.record(z.string(), z.number().int().min(0)).optional(),
    interiorTotalArea: z.number().min(0).max(1000000).optional(),
    interiorSelectedRooms: z.array(z.any()).optional(),
    interiorRoomInstances: z.array(z.any()).optional(),
    interiorCustomDimensions: z
      .record(
        z.string(),
        z.object({
          length: z.number().optional(),
          width: z.number().optional(),
          area: z.number().optional(),
        })
      )
      .optional(),
    projectType: z.enum(['new-space', 'whole-renovation', 'partial-renovation']).optional(),
    finishLevel: z.enum(['essential', 'premium', 'luxury']).optional(),

    // Legacy Exterior options
    exteriorType: z.string().min(1).max(64).optional(),
    exteriorScope: z.string().min(1).max(64).optional(),

    // New Exterior Three-Service System
    exteriorService: z.enum(['customization-rooms', 'construction-cost', 'design-cost']).optional(),
    exteriorPackageTier: z.enum(['basic', 'standard', 'premium']).optional(),
    exteriorTotalArea: z.number().finite().positive('Area must be greater than zero.').max(1000000).optional(),
    exteriorSelectedRooms: z
      .array(
        z.object({
          roomId: z.string().min(1),
          quantity: z.number().int().min(0),
          coverage: z.enum(['enclosed', 'covered', 'partially_covered', 'open_to_sky']).optional(),
          isCustomDimension: z.boolean().optional(),
          customLength: z.number().min(0).max(500).optional(),
          customWidth: z.number().min(0).max(500).optional(),
        })
      )
      .optional(),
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

    // ----------------------------------------------------
    // INTERIOR VALIDATION (STRICT & UNCHANGED)
    // ----------------------------------------------------
    if (data.projectCategory === 'interior') {
      if (!data.finishLevel) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please choose a valid finish level.',
          path: ['finishLevel'],
        })
      }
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
      return
    }

    // ----------------------------------------------------
    // EXTERIOR VALIDATION
    // ----------------------------------------------------
    if (data.projectCategory === 'exterior') {
      // 1. If using the new Three-Service Exterior Flow:
      if (data.exteriorService) {
        if (!data.exteriorPackageTier) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Please select a package (Basic, Standard, or Premium).',
            path: ['exteriorPackageTier'],
          })
        }

        if (data.exteriorService === 'customization-rooms') {
          const hasRooms =
            data.exteriorSelectedRooms &&
            data.exteriorSelectedRooms.some((r) => r.quantity > 0)
          if (!hasRooms) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Please configure at least one room with quantity greater than zero.',
              path: ['exteriorSelectedRooms'],
            })
          }
        } else if (data.exteriorService === 'construction-cost') {
          if (!data.exteriorTotalArea || data.exteriorTotalArea <= 0) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Please enter a valid total construction square footage greater than zero.',
              path: ['exteriorTotalArea'],
            })
          }
        } else if (data.exteriorService === 'design-cost') {
          if (!data.exteriorTotalArea || !Number.isFinite(data.exteriorTotalArea) || data.exteriorTotalArea <= 0) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Please enter a valid project square footage greater than zero.',
              path: ['exteriorTotalArea'],
            })
          }
        }
        return
      }

      // 2. Legacy Exterior Flow fallback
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
      if (!data.finishLevel) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please choose a valid finish level.',
          path: ['finishLevel'],
        })
      }
    }
  })

export type EstimateSubmissionInput = z.infer<typeof estimateSubmissionSchema>
