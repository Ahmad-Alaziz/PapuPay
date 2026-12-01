import {
  BookOpen,
  Clock,
  Layers,
  MessageSquareHeart,
  Printer,
  Stamp,
  Star,
  UserX,
  type LucideIcon,
} from "lucide-react";
import { Section, SectionHeading } from "@/components/section";
import { Reveal } from "@/components/motion/reveal";
import { sectionIds } from "@/lib/site";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Dictionary } from "@/i18n/dictionaries";

const guestIcons = [BookOpen, Stamp, Star, Layers];
const ownerIcons = [Printer, MessageSquareHeart, UserX, Clock];

interface LossCardProps {
  title: string;
  items: string[];
  icons: LucideIcon[];
  variant: "guests" | "owners";
}

const LossCard = ({ title, items, icons, variant }: LossCardProps) => {
  const owners = variant === "owners";
  return (
    <Card
      className={cn(
        "h-full gap-7 rounded-[2rem] text-base ring-0 [--card-spacing:--spacing(7)] sm:[--card-spacing:--spacing(9)]",
        owners ? "bg-leaf text-cream" : "bg-lime text-leaf",
      )}
    >
      <CardHeader>
        <CardTitle className="text-2xl font-bold sm:text-3xl">
          <h3>{title}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-5">
          {items.map((item, index) => {
            const Icon = icons[index % icons.length];
            return (
              <li key={item} className="flex gap-4">
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-2xl",
                    owners ? "bg-cream/10 text-lime" : "bg-leaf text-lime",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span
                  className={cn("pt-2 leading-relaxed", owners ? "text-cream/90" : "text-leaf/90")}
                >
                  {item}
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
};

export interface ProblemProps {
  problem: Dictionary["problem"];
}

export const Problem = ({ problem }: ProblemProps) => {
  return (
    <Section id={sectionIds.problem} aria-labelledby="problem-title">
      <SectionHeading
        id="problem-title"
        eyebrow={problem.eyebrow}
        title={problem.title}
        intro={problem.intro}
      />
      <div className="mt-12 grid gap-4 md:grid-cols-2 md:gap-5">
        <Reveal className="h-full">
          <LossCard
            title={problem.owners.title}
            items={problem.owners.items}
            icons={ownerIcons}
            variant="owners"
          />
        </Reveal>
        <Reveal className="h-full" delay={0.12}>
          <LossCard
            title={problem.guests.title}
            items={problem.guests.items}
            icons={guestIcons}
            variant="guests"
          />
        </Reveal>
      </div>
    </Section>
  );
};
