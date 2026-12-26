import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder, type GuildTextBasedChannel,
    MessageFlags,
    TextDisplayBuilder
} from "discord.js";
import moment from "moment";
import ms from "ms";
import {convertToEmojiToPng} from "../helper/emojis.js";
import {ExtendedClient} from "../types/ExtendedClient.js";
import {database} from "../main/database.js";
import {replacePlaceholders} from "../main/placeholder.js";
import {Logger} from "../main/logger.js";

export async function giveaway(client: ExtendedClient) {

    const data = await database.giveaways.findMany({
        where: {
            Ended: false,
            Paused: false,
            ChannelId: {not: null}
        }
    });

    if (!data) return;
    for (const giveaway1 of data) {
        let claimed = false;
        try {

            if (!giveaway1.ChannelId) continue
            if (!giveaway1.MessageId) continue

            const guild = await client.guilds.fetch(giveaway1.GuildId as string)
            if (!guild) continue;
            const channel = await guild.channels.fetch(giveaway1.ChannelId as string) as GuildTextBasedChannel
            if (!channel) continue;
            if (!channel.isSendable()) continue;
            const message = await channel.messages.fetch(giveaway1.MessageId as string)
            if (!message) continue;

            const duration = ms(giveaway1.Time as ms.StringValue)
            const createdAt = giveaway1.CreatedAt
            const endTime = moment(createdAt).add(duration, "milliseconds").toDate()

            const timeStamp = Math.floor(endTime.getTime() / 1000)

            const now = new Date()
            if (now >= endTime) {

                if (!client.user) continue;

                // Load before claiming, so a failed request here is simply retried on the next tick
                const emoji = await convertToEmojiToPng("giveaway");

                // Claim the giveaway atomically BEFORE sending anything. Only one tick / shard / process
                // gets count === 1, everyone else skips, so the winner message is sent only once.
                const claim = await database.giveaways.updateMany({
                    where: {
                        UUID: giveaway1.UUID,
                        Ended: false,
                        Paused: false
                    },
                    data: {
                        Ended: true,
                        EndedAt: new Date(),
                        EndedBy: "System"
                    }
                })
                if (claim.count !== 1) continue;
                claimed = true;

                // Reload, someone could have entered or left since findMany
                const current = await database.giveaways.findUnique({
                    where: {
                        UUID: giveaway1.UUID
                    }
                })
                const entrys = [...new Set((current ?? giveaway1).Entrys.filter(entry => entry))];

                // Fisher-Yates shuffle
                for (let i = entrys.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [entrys[i], entrys[j]] = [entrys[j], entrys[i]];
                }
                const doneWinners = entrys.slice(0, giveaway1.Winners ?? 1);

                await database.giveaways.update({
                    where: {
                        UUID: giveaway1.UUID
                    },
                    data: {
                        WinnerIds: {
                            set: doneWinners
                        }
                    }
                })

                const placeholderType = {
                    giveaway: {
                        action: {
                            message: ""
                        },
                        prize: giveaway1.Prize as string,
                        winner: String(giveaway1.Winners),
                        requirements: giveaway1.Requirements[0] ? `<@&${giveaway1.Requirements[0]}>` : "No requirements",
                        hostedBy: `<@${giveaway1.HostedBy}>`,
                        duration: `<t:${timeStamp}:R>`,
                        entrys: entrys.length.toString()
                    }
                }
                const gMessage = replacePlaceholders(giveaway1.Content ?? "", placeholderType)

                await message.edit({
                    components: [
                        new ContainerBuilder().addTextDisplayComponents(
                            new TextDisplayBuilder()
                                .setContent(gMessage)
                        ).addActionRowComponents(
                            new ActionRowBuilder<ButtonBuilder>().addComponents(
                                new ButtonBuilder()
                                    .setCustomId(`giveaway-enter:${giveaway1.UUID}`)
                                    .setEmoji("<:giveaway:1366020996934668419>")
                                    .setStyle(ButtonStyle.Secondary)
                                    .setDisabled(true)
                            )),

                    ],
                    flags: MessageFlags.IsComponentsV2,
                }).catch((e) => Logger.error(`Giveaway ${giveaway1.UUID}: could not edit message: ${e}`))

                const endedMsg = await message.reply({
                    content: `## ${emoji} **Giveaway Winners** \n\n` +
                        `**Winners:** \n` +
                        `${doneWinners.map((winner) => `<@${winner}>`).join(", ") || "No winners"}` +
                        `\n> **Giveaway ended at:** <t:${timeStamp}:F>` +
                        `\n> **Giveaway ended by:** ${client.user.tag}`,
                    allowedMentions: {users: doneWinners},
                    embeds: [],
                    components: [],
                    flags: MessageFlags.SuppressEmbeds,
                })

                await database.giveaways.update(
                    {
                        where: {
                            UUID: giveaway1.UUID
                        },
                        data: {
                            EndedMessage: (endedMsg).id,
                        }
                    })

            }
        } catch (e) {
            if (claimed) Logger.error(`Giveaway ${giveaway1.UUID} failed: ${e}`)
        }
    }
}
