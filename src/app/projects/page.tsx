import { Column, Flex, Heading, Meta, Schema } from "@once-ui-system/core";
import { baseURL } from "@/resources";
import { Projects } from "@/components/components/Projects";

export async function generateMetadata() {
  return Meta.generate({
    title: "Hitomi Projects",
    description: "A some of my projects",
    baseURL: baseURL,
    image: `/api/og/generate?title=${encodeURIComponent("Hitomi Projects")}`,
    path: "/projects",
  });
}

export default function Work() {
  return (
    <Flex fill paddingX="l" paddingY="m" direction="column" gap="24" horizontal="center">
      <Column maxWidth="m">
        <Schema
          as="webPage"
          baseURL={baseURL}
          path={"/projects"}
          title={"Hitomi Projects"}
          description={"A some of my projects"}
          image={`/api/og/generate?title=${encodeURIComponent("Hitomi Projects")}`}
        />
        <Heading marginBottom="l" variant="heading-strong-xl" align="center">
          Hitomi Projects
        </Heading>
        <Projects />
      </Column>
    </Flex>
  );
}
