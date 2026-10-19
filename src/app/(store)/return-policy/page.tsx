import PolicyPage from '@/components/ui/PolicyPage';

export default function ReturnPolicyPage() {
  return (
    <PolicyPage
      titleEn="Return and Exchange Policy"
      titleAr="سياسة الاسترجاع والاستبدال"
      sections={[
        {
          headingEn: 'Inspection on delivery',
          headingAr: 'الفحص عند الاستلام',
          bodyEn: 'Please inspect the product when it arrives and before completing receipt when possible. Check the model, visible condition, main accessories, and packaging. If there is an obvious issue, contact support as soon as possible.',
          bodyAr: 'يرجى فحص المنتج عند وصوله وقبل إتمام الاستلام قدر الإمكان. تأكد من الموديل، الحالة الظاهرة، الملحقات الأساسية، والتغليف. إذا ظهرت مشكلة واضحة، تواصل مع الدعم في أقرب وقت.',
        },
        {
          headingEn: 'Wrong or damaged item',
          headingAr: 'منتج خاطئ أو تالف',
          bodyEn: 'If you receive a wrong item, missing main accessory, or a product damaged during delivery, we will review the case and arrange replacement, return, or support according to product condition and availability.',
          bodyAr: 'إذا استلمت منتجا خاطئا، أو ملحقا أساسيا ناقصا، أو منتجا تالفا أثناء التوصيل، سنراجع الحالة ونرتب الاستبدال أو الاسترجاع أو الدعم حسب حالة المنتج وتوفره.',
        },
        {
          headingEn: 'Return and exchange timeframe',
          headingAr: 'مدة الاسترجاع والاستبدال',
          bodyEn: 'Please report any problem as soon as you receive your order. Eligibility for return or exchange is confirmed by our support team for each case, together with any warranty or supplier terms that apply to the product.',
          bodyAr: 'يرجى الإبلاغ عن أي مشكلة فور استلام طلبك. يتم تأكيد أحقية الاسترجاع أو الاستبدال من فريق الدعم لكل حالة على حدة، مع مراعاة شروط الضمان أو المورد الخاصة بالمنتج.',
        },
        {
          headingEn: 'Condition of returned products',
          headingAr: 'حالة المنتج المرتجع',
          bodyEn: 'Returned products should be unused, clean, complete, and in original packaging with all accessories, manuals, warranty documents, and invoice or order reference. Products damaged by misuse may not qualify for return.',
          bodyAr: 'يجب أن يكون المنتج المرتجع غير مستخدم، نظيفا، كاملا، وفي عبوته الأصلية مع جميع الملحقات، الكتيبات، مستندات الضمان، ورقم الفاتورة أو الطلب. المنتجات المتضررة بسبب سوء الاستخدام قد لا تكون مؤهلة للاسترجاع.',
        },
        {
          headingEn: 'Warranty cases',
          headingAr: 'حالات الضمان',
          bodyEn: 'Manufacturing defects after use are handled according to the warranty terms of the brand, supplier, or authorized service center. Warranty handling may require inspection before approval.',
          bodyAr: 'عيوب الصناعة التي تظهر بعد الاستخدام يتم التعامل معها وفقا لشروط ضمان العلامة التجارية أو المورد أو مركز الخدمة المعتمد. قد يتطلب الضمان فحص المنتج قبل الموافقة.',
        },
        {
          headingEn: 'Support contact',
          headingAr: 'التواصل مع الدعم',
          bodyEn: 'For return or exchange support, contact us through the contact page and include your order number, phone number, product name, photos if available, and a short description of the issue.',
          bodyAr: 'للدعم في الاسترجاع أو الاستبدال، تواصل معنا من خلال صفحة التواصل مع ذكر رقم الطلب، رقم الهاتف، اسم المنتج، صور إن وجدت، ووصف مختصر للمشكلة.',
        },
      ]}
    />
  );
}
