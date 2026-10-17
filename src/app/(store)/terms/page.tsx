import PolicyPage from '@/components/ui/PolicyPage';

export default function TermsPage() {
  return (
    <PolicyPage
      titleEn="Terms and Conditions"
      titleAr="الشروط والأحكام"
      sections={[
        {
          headingEn: 'Order confirmation',
          headingAr: 'تأكيد الطلب',
          bodyEn: 'Submitting an order means you are requesting to buy the selected products. For Cash on Delivery orders, IM ZONE may contact you by phone before dispatch to confirm customer details, address, product availability, and order value.',
          bodyAr: 'إرسال الطلب يعني أنك تطلب شراء المنتجات المحددة. في طلبات الدفع عند الاستلام، قد تتواصل IM ZONE معك هاتفيا قبل الشحن لتأكيد بيانات العميل، العنوان، توفر المنتج، وقيمة الطلب.',
        },
        {
          headingEn: 'Pricing and availability',
          headingAr: 'الأسعار والتوفر',
          bodyEn: 'Prices are shown in Egyptian pounds and may change without prior notice. Product availability, offers, and delivery timing are subject to stock confirmation before dispatch.',
          bodyAr: 'تظهر الأسعار بالجنيه المصري وقد تتغير دون إشعار مسبق. توفر المنتجات، العروض، ومواعيد التوصيل تخضع لتأكيد المخزون قبل الشحن.',
        },
        {
          headingEn: 'Delivery',
          headingAr: 'التوصيل',
          bodyEn: 'Delivery depends on the customer area, product size, courier capacity, holidays, and confirmation response. Customers should provide a complete and accurate address, phone number, and any useful delivery notes.',
          bodyAr: 'يعتمد التوصيل على منطقة العميل، حجم المنتج، طاقة شركة الشحن، العطلات، وسرعة تأكيد الطلب. يجب على العميل إدخال عنوان كامل ودقيق، رقم هاتف، وأي ملاحظات مفيدة للتوصيل.',
        },
        {
          headingEn: 'Cash on Delivery',
          headingAr: 'الدفع عند الاستلام',
          bodyEn: 'Cash on Delivery means payment is collected when the order arrives. No upfront payment is required for COD orders. The customer should be available at the confirmed address and phone number during delivery.',
          bodyAr: 'الدفع عند الاستلام يعني تحصيل قيمة الطلب عند وصوله. لا يلزم دفع مقدم في طلبات الدفع عند الاستلام. يجب أن يكون العميل متاحا على العنوان ورقم الهاتف المؤكدين أثناء التوصيل.',
        },
        {
          headingEn: 'Cancellation',
          headingAr: 'إلغاء الطلب',
          bodyEn: 'You may request cancellation before dispatch by contacting support. After dispatch, cancellation depends on courier status and may require refusing receipt according to delivery handling rules.',
          bodyAr: 'يمكنك طلب إلغاء الطلب قبل الشحن من خلال التواصل مع الدعم. بعد الشحن، يعتمد الإلغاء على حالة شركة التوصيل وقد يتطلب رفض الاستلام وفقا لقواعد التعامل مع الشحنة.',
        },
        {
          headingEn: 'Warranty and support',
          headingAr: 'الضمان والدعم',
          bodyEn: 'Warranty coverage follows the terms of the brand, supplier, or authorized service provider. IM ZONE can help guide customers to the correct support process, but warranty approval may require product inspection.',
          bodyAr: 'تغطية الضمان تخضع لشروط العلامة التجارية أو المورد أو مركز الخدمة المعتمد. يمكن لـ IM ZONE مساعدة العملاء في معرفة خطوات الدعم المناسبة، لكن الموافقة على الضمان قد تتطلب فحص المنتج.',
        },
        {
          headingEn: 'Customer responsibility',
          headingAr: 'مسؤولية العميل',
          bodyEn: 'Customers are responsible for entering correct order information, checking product details before purchase, receiving the order at the agreed location, and keeping invoice or order reference details for support.',
          bodyAr: 'يتحمل العميل مسؤولية إدخال بيانات طلب صحيحة، مراجعة تفاصيل المنتج قبل الشراء، استلام الطلب في المكان المتفق عليه، والاحتفاظ ببيانات الفاتورة أو رقم الطلب للدعم.',
        },
      ]}
    />
  );
}
