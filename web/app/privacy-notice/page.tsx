"use client";

import { Page } from "@/components/ui";
import { useApp } from "@/lib/app-context";

const NOTICE = {
  en: { title: "Privacy notice (draft for legal review)", items: [
    "Checking a message, link, screenshot or QR code works without an account. The content is analysed in memory and not stored.",
    "We keep anonymous check metadata (verdict, which warning signs fired, timing, a one-way hash) for 30 days to monitor quality.",
    "History is off by default. If you turn it on, a masked excerpt (phone, card, IIN, email replaced) is stored encrypted and deleted after the period you choose.",
    "Community reports are stored only with your explicit consent, masked, and reviewed by moderators. A single report never becomes a public accusation.",
    "Your messages are never sent to third-party AI services and never used for advertising. Personal communication data is never sold.",
    "QORGAN is designed to be hosted in Kazakhstan; the operator of this service must confirm the actual hosting location in the final privacy policy. You can download all your data or delete your account at any time in Privacy settings.",
    "QORGAN never asks for bank card numbers, passwords, one-time codes or identity documents.",
  ] },
  ru: { title: "Уведомление о конфиденциальности (проект для юридической проверки)", items: [
    "Проверка сообщения, ссылки, скриншота или QR-кода работает без аккаунта. Содержимое анализируется в памяти и не сохраняется.",
    "Анонимные данные проверки (вердикт, сработавшие признаки, время, односторонний хеш) хранятся 30 дней для контроля качества.",
    "История по умолчанию выключена. Если включить её, замаскированный фрагмент (телефон, карта, ИИН, почта заменены) хранится в зашифрованном виде и удаляется в выбранный срок.",
    "Жалобы сохраняются только с вашего явного согласия, в замаскированном виде, и проверяются модераторами. Одна жалоба никогда не становится публичным обвинением.",
    "Ваши сообщения никогда не передаются сторонним ИИ-сервисам и не используются для рекламы. Данные личной переписки никогда не продаются.",
    "QORGAN рассчитан на размещение в Казахстане; оператор сервиса должен подтвердить фактическое место хранения в окончательной политике конфиденциальности. Вы можете скачать все свои данные или удалить аккаунт в настройках приватности.",
    "QORGAN никогда не просит номера карт, пароли, одноразовые коды или документы.",
  ] },
  kk: { title: "Құпиялылық туралы хабарлама (заңгерлік тексеруге арналған жоба)", items: [
    "Хабарды, сілтемені, скриншотты не QR-кодты тексеру аккаунтсыз жұмыс істейді. Мазмұн жадта талданып, сақталмайды.",
    "Сапаны бақылау үшін анонимді деректер (қорытынды, іске қосылған белгілер, уақыт, бір жақты хеш) 30 күн сақталады.",
    "Тарих әдепкіде өшірулі. Оны қоссаңыз, жасырылған үзінді (телефон, карта, ЖСН, пошта ауыстырылған) шифрланып сақталады және таңдалған мерзімде жойылады.",
    "Шағымдар тек айқын келісіміңізбен, жасырылған түрде сақталып, модераторлармен тексеріледі. Бір шағым ешқашан жария айыптауға айналмайды.",
    "Хабарларыңыз ешқашан үшінші тараптың ЖИ қызметтеріне жіберілмейді және жарнамаға пайдаланылмайды. Жеке хат алмасу деректері сатылмайды.",
    "QORGAN Қазақстанда орналастыруға арналған; сервис операторы деректердің нақты сақталу орнын түпкілікті құпиялылық саясатында растауы тиіс. Құпиялылық баптауында барлық деректеріңізді жүктеп алуға не аккаунтты жоюға болады.",
    "QORGAN ешқашан карта нөмірін, құпиясөзді, бір реттік кодты не құжатты сұрамайды.",
  ] },
};

export default function PrivacyNotice() {
  const { lang } = useApp();
  const n = NOTICE[lang];
  return (
    <Page title={n.title}>
      <ul className="list-disc space-y-3 pl-5 prose-measure">{n.items.map((x) => <li key={x}>{x}</li>)}</ul>
    </Page>
  );
}
