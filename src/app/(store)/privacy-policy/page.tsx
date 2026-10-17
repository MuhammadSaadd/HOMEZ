import PolicyPage from '@/components/ui/PolicyPage';

export default function PrivacyPolicyPage() {
  return (
    <PolicyPage
      titleEn="Privacy Policy"
      titleAr="سياسة الخصوصية"
      sections={[
        {
          headingEn: 'Customer data we collect',
          headingAr: 'البيانات التي نجمعها',
          bodyEn: 'When you place an order, we collect the information needed to process it, including your name, phone number, optional second phone, email if provided, delivery address, city, area, order notes, products ordered, quantities, and order value.',
          bodyAr: 'عند إتمام الطلب، نجمع البيانات اللازمة لتنفيذه مثل الاسم، رقم الهاتف، رقم هاتف إضافي اختياري، البريد الإلكتروني إذا تم إدخاله، عنوان التوصيل، المدينة، المنطقة، ملاحظات الطلب، المنتجات المطلوبة، الكميات، وقيمة الطلب.',
        },
        {
          headingEn: 'How we use phone and address details',
          headingAr: 'استخدام رقم الهاتف والعنوان',
          bodyEn: 'We use your phone number and address to confirm the order, arrange delivery, contact you if delivery details are unclear, and provide after-sales support related to your order.',
          bodyAr: 'نستخدم رقم الهاتف والعنوان لتأكيد الطلب، ترتيب التوصيل، التواصل معك إذا كانت بيانات التوصيل غير واضحة، وتقديم دعم ما بعد البيع المرتبط بطلبك.',
        },
        {
          headingEn: 'Order confirmation calls',
          headingAr: 'مكالمات تأكيد الطلب',
          bodyEn: 'For Cash on Delivery orders, we may call you before dispatch to confirm the order details, delivery address, product availability, and expected delivery handling.',
          bodyAr: 'في طلبات الدفع عند الاستلام، قد نتصل بك قبل الشحن لتأكيد تفاصيل الطلب، عنوان التوصيل، توفر المنتج، وطريقة التوصيل المتوقعة.',
        },
        {
          headingEn: 'Sharing customer data',
          headingAr: 'مشاركة بيانات العملاء',
          bodyEn: 'We do not sell customer data. We may share only the delivery information required with courier or delivery partners so they can complete your shipment.',
          bodyAr: 'لا نبيع بيانات العملاء. قد نشارك بيانات التوصيل الضرورية فقط مع شركات الشحن أو شركاء التوصيل لإتمام عملية التسليم.',
        },
        {
          headingEn: 'Payment information',
          headingAr: 'بيانات الدفع',
          bodyEn: 'Cash on Delivery does not require online card details. If online payment is enabled in the future, card or wallet details should be processed by the payment provider and not stored by IM ZONE.',
          bodyAr: 'الدفع عند الاستلام لا يتطلب إدخال بيانات بطاقة إلكترونية. إذا تم تفعيل الدفع الإلكتروني لاحقا، فستتم معالجة بيانات البطاقة أو المحفظة من خلال مزود الدفع ولا تحتفظ IM ZONE بها.',
        },
        {
          headingEn: 'Data protection and updates',
          headingAr: 'حماية البيانات وتحديثها',
          bodyEn: 'We take reasonable steps to keep order information secure and use it only for store operations, delivery, support, and legal or accounting requirements. You may contact us to correct your order contact details.',
          bodyAr: 'نتخذ خطوات مناسبة للحفاظ على بيانات الطلبات ونستخدمها فقط لأغراض تشغيل المتجر، التوصيل، الدعم، والمتطلبات القانونية أو المحاسبية. يمكنك التواصل معنا لتصحيح بيانات التواصل الخاصة بطلبك.',
        },
      ]}
    />
  );
}
