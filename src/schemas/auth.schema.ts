import { t } from 'elysia'

export const registerBodySchema = t.Object( {
    email: t.String( { 
        format: 'email' ,
        minLength: 5, 
        maxLength: 255,
        error: 'รูปแบบอีเมลไม่ถูกต้อง หรือความยาวต้องอยู่ระหว่าง 5 - 255 ตัวอักษร'
    }),
    password : t.String( {
        minLength: 8 ,
        maxLength:72,
        error: 'รหัสผ่านต้องมีความยาว 8-72 ตัวอักษร'
    }),
    name: t.String({ 
        minLength: 1,
        maxLength: 100,
        error:'กรุณาระบุชื่อ (ความยาวไม่เกิน 100 ตัวอักษร)'
    }),
})

export const loginBodySchema = t.Object({
  email: t.String({ format: 'email', error: 'รูปแบบอีเมลไม่ถูกต้อง',  }),
  password: t.String({ minLength: 1 ,error: 'กรุณากรอกรหัสผ่าน',  }),
})

export type RegisterBody = typeof registerBodySchema.static
export type LoginBody = typeof loginBodySchema.static