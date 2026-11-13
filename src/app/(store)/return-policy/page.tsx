import PolicyPage from '@/components/ui/PolicyPage';
import { DEFECT_DAYS, RETURN_DAYS } from '@/lib/returnsPolicy';
import { STORE_PHONE_DISPLAY } from '@/lib/sitePublic';

/**
 * Wording follows Egyptian Consumer Protection Law No. 181/2018 as summarised by the Consumer Protection Agency
 * (cpa.gov.eg, "ما هي سياسة الاستبدال والاسترجاع؟"). Statutory periods and exceptions must not be narrowed here.
 */
export default function ReturnPolicyPage() {
  const phone = STORE_PHONE_DISPLAY;
  return (
    <PolicyPage
      titleEn="Returns and Exchanges Policy"
      titleAr="سياسة الاسترجاع والاستبدال"
      sections={[
        {
          headingEn: 'In short',
          headingAr: 'باختصار',
          bodyEn: `You can return or exchange a product within ${RETURN_DAYS} days of receiving it, without giving a reason. If a product is defective, you can return or exchange it within ${DEFECT_DAYS} days of receiving it. These are your rights under Egyptian Consumer Protection Law No. 181 of 2018, and nothing in this policy limits them.`,
          bodyAr: `يمكنك استرجاع المنتج أو استبداله خلال ${RETURN_DAYS} يومًا من تاريخ استلامه دون إبداء أسباب. وإذا كان المنتج معيبًا يمكنك استرجاعه أو استبداله خلال ${DEFECT_DAYS} يومًا من تاريخ الاستلام. هذه حقوقك وفقًا لقانون حماية المستهلك المصري رقم 181 لسنة 2018، ولا يقيدها أي بند في هذه السياسة.`,
        },
        {
          headingEn: `Return or exchange within ${RETURN_DAYS} days (no reason needed)`,
          headingAr: `الاسترجاع أو الاستبدال خلال ${RETURN_DAYS} يومًا (دون إبداء أسباب)`,
          bodyEn: `Within ${RETURN_DAYS} days of delivery you may exchange the product or return it for a refund of the amount paid, without stating a reason and without bearing any charges. Refunds are made by the same method you paid with (cash on delivery orders are refunded in cash or by a method you agree to).`,
          bodyAr: `خلال ${RETURN_DAYS} يومًا من الاستلام يحق لك استبدال المنتج أو إعادته مع استرداد المبلغ المدفوع، دون إبداء أسباب ودون تحمل أية نفقات. يتم رد المبلغ بنفس طريقة الدفع (طلبات الدفع عند الاستلام تُرد نقدًا أو بطريقة تتفق عليها معنا).`,
        },
        {
          headingEn: 'Condition of the product',
          headingAr: 'حالة المنتج',
          bodyEn: 'Please return the product in the same condition you received it, with its accessories, manuals, warranty card and, where possible, its original packaging. Opening the box to inspect the product is fine. The no-reason return or exchange does not apply if the product is no longer in the condition it was sold in for a reason attributable to the customer (for example damage, misuse, or missing parts).',
          bodyAr: 'يرجى إعادة المنتج بنفس الحالة التي استلمته بها، مع ملحقاته وكتيباته وبطاقة الضمان، وفي عبوته الأصلية قدر الإمكان. فتح العبوة لفحص المنتج لا يمنع الاسترجاع. لا ينطبق حق الاسترجاع أو الاستبدال دون سبب إذا لم يعد المنتج بالحالة التي كان عليها وقت البيع لسبب يرجع إلى العميل (مثل التلف أو سوء الاستخدام أو فقد أجزاء).',
        },
        {
          headingEn: 'Legal exceptions',
          headingAr: 'الاستثناءات القانونية',
          bodyEn: 'As set out in the law, the no-reason return or exchange does not apply where the nature, characteristics or packaging of the product prevent its return or make it impossible to restore it to its condition at the time of sale (for example, personal-care devices such as shavers, trimmers or epilators that have been used, for hygiene reasons), or to products made to a customer\'s own specifications. These exceptions never affect your rights for defective products.',
          bodyAr: 'وفقًا للقانون، لا ينطبق الاسترجاع أو الاستبدال دون سبب إذا كانت طبيعة المنتج أو خصائصه أو طريقة تعبئته تحول دون رده أو يستحيل معها إعادته إلى حالته وقت البيع (مثل أجهزة العناية الشخصية كماكينات الحلاقة والتشذيب وإزالة الشعر بعد استخدامها، لأسباب صحية)، أو على المنتجات المصنعة بناءً على مواصفات خاصة حددها العميل. هذه الاستثناءات لا تمس حقوقك في حالة المنتج المعيب.',
        },
        {
          headingEn: `Defective products (${DEFECT_DAYS} days)`,
          headingAr: `المنتجات المعيبة (${DEFECT_DAYS} يومًا)`,
          bodyEn: `If the product has a defect, you may exchange it or return it for a refund within ${DEFECT_DAYS} days of receipt, at no additional cost to you. Once you report the defect, we complete the exchange or refund within one week. After this period, manufacturing defects are handled under the manufacturer's warranty where one applies.`,
          bodyAr: `إذا كان بالمنتج عيب يحق لك استبداله أو إعادته مع استرداد قيمته خلال ${DEFECT_DAYS} يومًا من الاستلام دون أية تكلفة إضافية. بعد إبلاغنا بالعيب نتم الاستبدال أو رد المبلغ خلال أسبوع. بعد هذه المدة يتم التعامل مع عيوب الصناعة وفقًا لضمان الشركة المصنعة إن وُجد.`,
        },
        {
          headingEn: 'Inspection on delivery',
          headingAr: 'الفحص عند الاستلام',
          bodyEn: 'Please check the model, visible condition and main accessories when your order arrives. If you receive a wrong item, a missing main accessory, or a product damaged in delivery, tell us as soon as possible and we will exchange it or refund you.',
          bodyAr: 'يرجى التأكد من الموديل والحالة الظاهرة والملحقات الأساسية عند وصول طلبك. إذا استلمت منتجًا خاطئًا أو ناقصًا ملحقًا أساسيًا أو تالفًا أثناء التوصيل، أبلغنا في أقرب وقت وسنستبدله أو نرد لك المبلغ.',
        },
        {
          headingEn: 'Warranty',
          headingAr: 'الضمان',
          bodyEn: 'Where a product page lists a manufacturer warranty, it is provided under the terms of the brand or its authorised service provider. Warranty terms are in addition to, and never replace, your legal rights above.',
          bodyAr: 'عندما تذكر صفحة المنتج ضمانًا من الشركة المصنعة، فهو يخضع لشروط العلامة التجارية أو مركز الخدمة المعتمد. شروط الضمان تُضاف إلى حقوقك القانونية الموضحة أعلاه ولا تحل محلها.',
        },
        {
          headingEn: 'How to request a return or exchange',
          headingAr: 'طريقة طلب الاسترجاع أو الاستبدال',
          bodyEn: `Call or WhatsApp us on ${phone}, or use the contact page, with your order number, the product name and a short description (photos help for defects). We will confirm the next steps and arrange collection.`,
          bodyAr: `اتصل بنا أو راسلنا على واتساب على ${phone}، أو من خلال صفحة التواصل، مع رقم الطلب واسم المنتج ووصف مختصر (الصور تساعد في حالة العيوب). سنؤكد لك الخطوات التالية ونرتب استلام المنتج.`,
        },
      ]}
    />
  );
}
